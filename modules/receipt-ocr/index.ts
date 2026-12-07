import { requireOptionalNativeModule } from 'expo';

// iOS only; null on web and Android, which keep the server reader or typing the lines in
export default requireOptionalNativeModule<{ readRows(url: string): Promise<string[]> }>('ReceiptOcr');
