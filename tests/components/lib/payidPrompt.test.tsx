import { offerPayidSetup } from '@/lib/payidPrompt';

const mockConfirm = jest.fn();
const mockPush = jest.fn();
jest.mock('@/lib/alert', () => ({ confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));

beforeEach(() => { mockConfirm.mockReset(); mockPush.mockReset(); });

test('COL-E26 saying yes to "Add your PayID first" opens the account page at the PayID card', async () => {
  mockConfirm.mockResolvedValue(true);
  await offerPayidSetup('Add a PayID so people can pay you.');
  expect(mockConfirm).toHaveBeenCalledWith('Add your PayID first', 'Add a PayID so people can pay you.', 'Add PayID');
  expect(mockPush).toHaveBeenCalledWith('/account?payid=1');
});

test('COL-E26 cancelling stays where you are', async () => {
  mockConfirm.mockResolvedValue(false);
  await offerPayidSetup('x');
  expect(mockPush).not.toHaveBeenCalled();
});
