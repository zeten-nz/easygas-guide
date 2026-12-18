import { test, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/utils';
import { I18nProvider } from '../../i18n/i18n';
import type { Job, JobChecklist, JobStep, JobStepMeasurement } from '../../types/entities';

const authState: { user: { id: number; permissions: string[] } } = {
  user: { id: 2, permissions: ['jobs.view', 'checklist.execute'] },
};
vi.mock('../../features/auth/auth-context', () => ({
  useAuth: () => authState,
}));

vi.mock('../../api/jobs.api', () => ({
  fetchJobChecklist: vi.fn(),
  completeStep: vi.fn(),
  uploadStepPhoto: vi.fn(),
  editStep: vi.fn(),
  removeStepPhoto: vi.fn(),
  stepPhotoUrl: () => '/x.png',
}));
vi.mock('../../api/templates.api', () => ({ fetchAssignableTemplates: vi.fn() }));
import * as jobsApi from '../../api/jobs.api';
import { ChecklistSection } from './ChecklistSection';

const fetchJobChecklist = jobsApi.fetchJobChecklist as unknown as ReturnType<typeof vi.fn>;
const completeStep = jobsApi.completeStep as unknown as ReturnType<typeof vi.fn>;
const uploadStepPhoto = jobsApi.uploadStepPhoto as unknown as ReturnType<typeof vi.fn>;

const job = { id: 9, status: 'IN_PROGRESS', cycle: 1 } as unknown as Job;

const base = {
  unit: '',
  minValue: null,
  maxValue: null,
  expectedValue: null,
  options: null,
  expectedText: null,
  limitMode: 'HARD' as const,
  required: true,
  submittedValue: null,
  submittedText: null,
  isWithinRange: null,
};
const measurements: JobStepMeasurement[] = [
  { ...base, id: 1, name: 'Kompressiya farqi', kind: 'NUMBER', unit: '%', minValue: 0, maxValue: 10, limitMode: 'NOTE' },
  { ...base, id: 2, name: 'Mavjud xato kodlari', kind: 'TEXT' },
  { ...base, id: 3, name: 'Lyuft bormi?', kind: 'BOOLEAN', expectedValue: 0 },
  { ...base, id: 4, name: 'Tosol konturi', kind: 'SELECT', options: ['Asosiy', 'Pechka'], expectedText: 'Asosiy' },
];

function checklist(covered: [boolean, boolean]): JobChecklist {
  const step: JobStep = {
    id: 50,
    templateStepId: 7,
    sortOrder: 1,
    name: 'Qabul va diagnostika',
    description: null,
    requirements: 'Kompressiya farqi 10% dan oshmasligi shart\nXatolar yozib qo\'yiladi',
    isStop: false,
    riskWeight: 0,
    requiredPhotos: 2,
    measurements,
    status: 'PENDING',
    note: null,
    completedByName: null,
    completedAt: null,
    isCurrent: true,
    stopApproval: null,
    currentAttempt: 1,
    photos: [],
    photoSlots: [
      { id: 101, code: 'P01', label: 'Avto + davlat raqami', covered: covered[0] },
      { id: 102, code: 'P02', label: 'Odometr', covered: covered[1] },
    ],
    photoProgress: { have: covered.filter(Boolean).length, need: 2 },
  };
  return {
    id: 1,
    templateName: 'GBU',
    version: 1,
    assignedAt: '2026-12-17T08:00:00Z',
    completedAt: null,
    progress: { completed: 0, total: 1 },
    currentStepId: 50,
    steps: [step],
  };
}

beforeEach(() => {
  authState.user = { id: 2, permissions: ['jobs.view', 'checklist.execute'] };
  fetchJobChecklist.mockReset();
  completeStep.mockReset();
  uploadStepPhoto.mockReset();
});

test('each named photo slot has its own upload button that sends its slotId', async () => {
  fetchJobChecklist.mockResolvedValue(checklist([true, false]));
  uploadStepPhoto.mockResolvedValue(undefined);
  const { container } = renderWithProviders(<I18nProvider><ChecklistSection job={job} /></I18nProvider>);

  expect(await screen.findByText('Majburiy fotolar: 1/2')).toBeInTheDocument();
  expect(screen.getByText(/Odometr/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: /P02 Odometr/ }));
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  await userEvent.upload(input, new File(['x'], 'odo.png', { type: 'image/png' }));
  await waitFor(() => expect(uploadStepPhoto).toHaveBeenCalledWith(9, 50, expect.any(File), 102));
});

test('answers are sent per kind, and a NOTE deviation demands a note before submit', async () => {
  fetchJobChecklist.mockResolvedValue(checklist([true, true]));
  completeStep.mockResolvedValue(checklist([true, true]));
  renderWithProviders(<I18nProvider><ChecklistSection job={job} /></I18nProvider>);

  const submit = await screen.findByRole('button', { name: /bajarildi/i });
  await userEvent.type(screen.getByLabelText(/Kompressiya farqi/), '14');
  await userEvent.type(screen.getByLabelText(/Mavjud xato kodlari/), 'P0300');
  await userEvent.selectOptions(screen.getByLabelText(/Lyuft bormi/), '0');
  await userEvent.selectOptions(screen.getByLabelText(/Tosol konturi/), 'Asosiy');

  expect(screen.getByText(/«Kompressiya farqi» chegaradan tashqarida/)).toBeInTheDocument();
  expect(submit).toBeDisabled();

  await userEvent.type(screen.getByLabelText(/Izoh \(majburiy/), '3-silindr eski');
  expect(submit).toBeEnabled();
  await userEvent.click(submit);

  await waitFor(() => expect(completeStep).toHaveBeenCalled());
  expect(completeStep.mock.calls[0][2]).toEqual({
    note: '3-silindr eski',
    measurements: [
      { measurementId: 1, value: 14 },
      { measurementId: 2, valueText: 'P0300' },
      { measurementId: 3, value: 0 },
      { measurementId: 4, valueText: 'Asosiy' },
    ],
  });
});

function waitingStop(submittedById: number, teamMasterId: number | null = null): JobChecklist {
  const c = checklist([true, true]);
  c.steps[0] = {
    ...c.steps[0],
    isStop: true,
    status: 'WAITING_APPROVAL',
    stopApproval: {
      status: 'PENDING',
      attempt: 1,
      submittedById,
      teamMasterId,
      submittedByName: 'Test Master',
      submittedAt: '2026-12-17T10:14:30Z',
      decidedByName: null,
      decidedAt: null,
      rejectReason: null,
    },
  };
  return c;
}

test('a MASTER never gets decision buttons for a STOP they submitted (four-eyes)', async () => {
  authState.user = { id: 3, permissions: ['jobs.view', 'checklist.execute', 'stops.approve'] };
  fetchJobChecklist.mockResolvedValue(waitingStop(3));
  renderWithProviders(<I18nProvider><ChecklistSection job={job} /></I18nProvider>);

  expect(await screen.findByText(/boshqa Master tasdiqlashi kerak/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'STOPni tasdiqlash' })).not.toBeInTheDocument();
});

test('another MASTER does get the decision buttons', async () => {
  authState.user = { id: 4, permissions: ['jobs.view', 'checklist.execute', 'stops.approve'] };
  fetchJobChecklist.mockResolvedValue(waitingStop(3));
  renderWithProviders(<I18nProvider><ChecklistSection job={job} /></I18nProvider>);

  expect(await screen.findByRole('button', { name: 'STOPni tasdiqlash' })).toBeInTheDocument();
});

test('a linked USTA\'s STOP: other masters get no buttons, the team master does', async () => {
  authState.user = { id: 4, permissions: ['jobs.view', 'checklist.execute', 'stops.approve'] };
  fetchJobChecklist.mockResolvedValue(waitingStop(2, 5));
  const { unmount } = renderWithProviders(<I18nProvider><ChecklistSection job={job} /></I18nProvider>);
  expect(await screen.findByText(/unga biriktirilgan Master tasdiqlaydi/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'STOPni tasdiqlash' })).not.toBeInTheDocument();
  unmount();

  authState.user = { id: 5, permissions: ['jobs.view', 'checklist.execute', 'stops.approve'] };
  renderWithProviders(<I18nProvider><ChecklistSection job={job} /></I18nProvider>);
  expect(await screen.findByRole('button', { name: 'STOPni tasdiqlash' })).toBeInTheDocument();
});

test('a done step offers "Tahrirlash"; reopened, its previous answers are prefilled and photos can be replaced', async () => {
  const done = checklist([true, true]);
  const answered = measurements.map((m) =>
    m.id === 1 ? { ...m, submittedValue: 6 } : m.id === 2 ? { ...m, submittedText: 'P0300' } : m.id === 3 ? { ...m, submittedValue: 0 } : { ...m, submittedText: 'Asosiy' },
  );
  done.steps[0] = {
    ...done.steps[0],
    status: 'COMPLETED',
    isCurrent: false,
    measurements: answered,
    completedByName: 'Test Usta',
    completedAt: '2026-12-17T10:00:00Z',
    photos: [
      { id: 7, attempt: 1, slotId: 101, originalName: 'p01.png', mimeType: 'image/png', sizeBytes: 1, uploadedByName: 'U', createdAt: '' },
      { id: 8, attempt: 1, slotId: 102, originalName: 'p02.png', mimeType: 'image/png', sizeBytes: 1, uploadedByName: 'U', createdAt: '' },
    ],
  };
  done.currentStepId = null;
  const editing = structuredClone(done);
  editing.steps[0] = { ...editing.steps[0], status: 'PENDING', isCurrent: true };
  editing.currentStepId = 50;

  fetchJobChecklist.mockResolvedValueOnce(done).mockResolvedValue(editing);
  (jobsApi.editStep as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(editing);
  renderWithProviders(<I18nProvider><ChecklistSection job={job} /></I18nProvider>);

  await userEvent.click(await screen.findByRole('button', { name: 'Tahrirlash' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Tahrirlashni boshlash' }));
  await waitFor(() => expect(jobsApi.editStep).toHaveBeenCalledWith(9, 50));

  expect(await screen.findByLabelText(/Kompressiya farqi/)).toHaveValue('6');
  expect(screen.getByLabelText(/Mavjud xato kodlari/)).toHaveValue('P0300');
  expect(screen.getByLabelText(/Tosol konturi/)).toHaveValue('Asosiy');
  expect(screen.getAllByRole('button', { name: /Almashtirish/ })).toHaveLength(2);

  (jobsApi.removeStepPhoto as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
  await userEvent.click(screen.getByRole('button', { name: /Rasmni o'chirish: P02/ }));
  await waitFor(() => expect(jobsApi.removeStepPhoto).toHaveBeenCalledWith(9, 50, 8));
});
