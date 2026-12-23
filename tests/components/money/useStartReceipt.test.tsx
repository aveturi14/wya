// Starting a bill from a photo (docs/flows/bills.md). iOS refuses to open the camera unless permission
// was asked for first, so the button did nothing at all.
import { useStartReceipt } from '@/components/money/useStartReceipt';
import { act, renderHook } from '@testing-library/react-native';

const mockAsk = jest.fn(); const mockCamera = jest.fn(); const mockAlert = jest.fn(); const mockRpc = jest.fn();
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: () => mockAsk(),
  launchCameraAsync: () => mockCamera(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock('@/lib/receipts', () => ({ uploadReceiptPhoto: jest.fn(async () => 'receipts/e1/me/photo.jpg') }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockAsk.mockResolvedValue({ granted: true });
  mockCamera.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///r.jpg' }] });
  mockRpc.mockResolvedValue({ data: 'receipt-1', error: null });
});

const scan = async () => {
  const { result } = renderHook(() => useStartReceipt('me'));
  await act(() => result.current.start('e1', 'camera'));
};

test('BILL-H1 asks for the camera before opening it', async () => {
  await scan();
  expect(mockAsk.mock.invocationCallOrder[0]).toBeLessThan(mockCamera.mock.invocationCallOrder[0]);
  expect(mockRpc).toHaveBeenCalledWith('create_receipt', expect.objectContaining({ p_event_id: 'e1' }));
});

test('BILL-E47 says why when the camera is off, and starts nothing', async () => {
  mockAsk.mockResolvedValue({ granted: false });
  await scan();
  expect(mockAlert).toHaveBeenCalledWith('Camera is off for wya', expect.stringContaining('Settings'));
  expect(mockCamera).not.toHaveBeenCalled();
  expect(mockRpc).not.toHaveBeenCalled();
});

test('BILL-E47 says why when the camera cannot open', async () => {
  mockCamera.mockRejectedValue(new Error('Camera not available'));
  await scan();
  expect(mockAlert).toHaveBeenCalledWith("Couldn't open the camera", expect.any(String));
  expect(mockRpc).not.toHaveBeenCalled();
});
