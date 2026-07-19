import makeWASocket, { DisconnectReason, Browsers } from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { initAuthCreds } from '@whiskeysockets/baileys/lib/Utils/auth-utils';
import { BufferJSON } from '@whiskeysockets/baileys/lib/Utils/generics';
import { proto } from '@whiskeysockets/baileys';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

let sock: any = null;
let isConnected = false;
let reconnectTimeout: any = null;

const writeQueue: any[] = [];
let isWriting = false;

const processQueue = async () => {
  if (isWriting) return;
  isWriting = true;
  while (writeQueue.length > 0) {
    const task = writeQueue.shift();
    try {
      await task();
    } catch (err) {
      console.error('Queue write error:', err);
    }
  }
  isWriting = false;
};

export async function usePrismaAuthState() {
  const writeData = async (data: any, id: string) => {
    const value = JSON.stringify(data, BufferJSON.replacer);
    await prisma.whatsAppAuthState.upsert({
      where: { id },
      update: { value },
      create: { id, value }
    });
  };

  const readData = async (id: string) => {
    try {
      const row = await prisma.whatsAppAuthState.findUnique({ where: { id } });
      if (!row) return null;
      return JSON.parse(row.value, BufferJSON.reviver);
    } catch (error) {
      return null;
    }
  };

  const removeData = async (id: string) => {
    try {
      await prisma.whatsAppAuthState.delete({ where: { id } });
    } catch (error) {
      // Ignore
    }
  };

  const creds = (await readData('creds')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type: string, ids: string[]) => {
          const data: any = {};
          if (ids.length === 0) return data;

          const fullIds = ids.map(id => `${type}-${id}`);

          try {
            const rows = await prisma.whatsAppAuthState.findMany({
              where: { id: { in: fullIds } }
            });
            const rowsMap: Record<string, string> = {};
            for (const row of rows) {
              rowsMap[row.id] = row.value;
            }

            for (const id of ids) {
              const key = `${type}-${id}`;
              const rowValue = rowsMap[key];
              if (rowValue) {
                let parsed = JSON.parse(rowValue, BufferJSON.reviver);
                if (type === 'app-state-sync-key' && parsed) {
                  parsed = proto.Message.AppStateSyncKeyData.fromObject(parsed);
                }
                data[id] = parsed;
              }
            }
          } catch (error) {
            console.error('Batch read error:', error);
          }

          return data;
        },
        set: async (data: any) => {
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id];
              const key = `${category}-${id}`;
              writeQueue.push(async () => {
                if (value) {
                  await writeData(value, key);
                } else {
                  await removeData(key);
                }
              });
            }
          }
          processQueue(); // run in background
        }
      }
    },
    saveCreds: async () => {
      return writeData(creds, 'creds');
    }
  };
}

// Helper to ensure at least one AdminSetting exists
async function getSettingsId() {
  let setting = await prisma.adminSetting.findFirst();
  if (!setting) {
    setting = await prisma.adminSetting.create({ data: {} });
  }
  return setting.id;
}

export async function connectToWhatsApp() {
  // Clear any existing reconnect timeout
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  // Clean up old socket listeners
  if (sock) {
    try {
      sock.ev.removeAllListeners('connection.update');
      sock.ev.removeAllListeners('creds.update');
      sock.end(new Error('Reconnecting'));
    } catch (err) {
      // Ignore
    }
    sock = null;
  }

  try {
    const { state, saveCreds } = await usePrismaAuthState();

    sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      logger: pino({ level: 'error' })
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update: any) => {
      const { connection, lastDisconnect, qr } = update;
      const settingsId = await getSettingsId();

      if (qr) {
        console.log('\n==================================================================');
        console.log('SCAN QR CODE BELOW TO CONNECT THE ADMIN WHATSAPP NOTIFICATION BOT:');
        console.log('==================================================================\n');
        qrcode.generate(qr, { small: true });
        console.log('\n==================================================================\n');

        await prisma.adminSetting.update({
          where: { id: settingsId },
          data: { qrCode: qr, whatsappConnected: false }
        }).catch((err: any) => {
          console.error('Failed to save QR code in settings:', err);
        });
      }

      if (connection === 'close') {
        isConnected = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        console.log(`WhatsApp connection closed (status code: ${statusCode}). Reconnecting: ${shouldReconnect}`);

        await prisma.adminSetting.update({
          where: { id: settingsId },
          data: { qrCode: null, whatsappConnected: false }
        }).catch(() => { });

        if (shouldReconnect) {
          reconnectTimeout = setTimeout(() => connectToWhatsApp(), 5000);
        }
      } else if (connection === 'open') {
        console.log('====================================================');
        console.log('✅ WHATSAPP NOTIFICATION BOT CONNECTED SUCCESSFULLY!');
        console.log('====================================================');
        isConnected = true;

        await prisma.adminSetting.update({
          where: { id: settingsId },
          data: { qrCode: null, whatsappConnected: true }
        }).catch(() => { });
      }
    });

    sock.ev.on('creds.update', saveCreds);
  } catch (err) {
    console.error('Failed to initialize Baileys WhatsApp client:', err);
    reconnectTimeout = setTimeout(() => connectToWhatsApp(), 5000);
  }
}

export async function sendWhatsAppNotification(toPhone: string, message: string) {
  if (!sock || !isConnected) {
    console.log('\n⚠️ WhatsApp notification not dispatched. WhatsApp bot is not active or authenticated yet.');
    console.log('Notification Content:\n', message, '\n');
    return false;
  }

  try {
    let cleanPhone = toPhone.replace(/[^0-9]/g, '');
    if (!cleanPhone.startsWith('91') && cleanPhone.length === 10) {
      cleanPhone = '91' + cleanPhone;
    }
    const jid = `${cleanPhone}@s.whatsapp.net`;

    const [result] = await sock.onWhatsApp(jid);
    if (!result || !result.exists) {
      console.error(`[WhatsApp Error] Number ${cleanPhone} is NOT registered on WhatsApp.`);
      return false;
    }

    await sock.sendMessage(jid, { text: message });
    console.log(`[WhatsApp Success] Booking notification dispatched to admin JID: ${jid}`);
    return true;
  } catch (err) {
    console.error('Error dispatching WhatsApp notification via Baileys:', err);
    return false;
  }
}

export function getWhatsAppStatus() {
  return isConnected;
}

export async function disconnectWhatsApp() {
  if (sock) {
    try {
      await sock.logout();
    } catch (err) {
      console.error('Error logging out of WhatsApp:', err);
    }
  }
  await prisma.whatsAppAuthState.deleteMany().catch(() => { });
  const settingsId = await getSettingsId();
  await prisma.adminSetting.update({
    where: { id: settingsId },
    data: { qrCode: null, whatsappConnected: false }
  }).catch(() => { });

  isConnected = false;
  sock = null;
}
