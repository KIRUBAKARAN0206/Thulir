"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.usePrismaAuthState = usePrismaAuthState;
exports.connectToWhatsApp = connectToWhatsApp;
exports.sendWhatsAppNotification = sendWhatsAppNotification;
exports.getWhatsAppStatus = getWhatsAppStatus;
exports.disconnectWhatsApp = disconnectWhatsApp;
const baileys_1 = __importStar(require("@whiskeysockets/baileys"));
const pino_1 = __importDefault(require("pino"));
const qrcode_terminal_1 = __importDefault(require("qrcode-terminal"));
const auth_utils_1 = require("@whiskeysockets/baileys/lib/Utils/auth-utils");
const generics_1 = require("@whiskeysockets/baileys/lib/Utils/generics");
const baileys_2 = require("@whiskeysockets/baileys");
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
let sock = null;
let isConnected = false;
let reconnectTimeout = null;
const writeQueue = [];
let isWriting = false;
const processQueue = () => __awaiter(void 0, void 0, void 0, function* () {
    if (isWriting)
        return;
    isWriting = true;
    while (writeQueue.length > 0) {
        const task = writeQueue.shift();
        try {
            yield task();
        }
        catch (err) {
            console.error('Queue write error:', err);
        }
    }
    isWriting = false;
});
function usePrismaAuthState() {
    return __awaiter(this, void 0, void 0, function* () {
        const writeData = (data, id) => __awaiter(this, void 0, void 0, function* () {
            const value = JSON.stringify(data, generics_1.BufferJSON.replacer);
            yield prisma.whatsAppAuthState.upsert({
                where: { id },
                update: { value },
                create: { id, value }
            });
        });
        const readData = (id) => __awaiter(this, void 0, void 0, function* () {
            try {
                const row = yield prisma.whatsAppAuthState.findUnique({ where: { id } });
                if (!row)
                    return null;
                return JSON.parse(row.value, generics_1.BufferJSON.reviver);
            }
            catch (error) {
                return null;
            }
        });
        const removeData = (id) => __awaiter(this, void 0, void 0, function* () {
            try {
                yield prisma.whatsAppAuthState.delete({ where: { id } });
            }
            catch (error) {
                // Ignore
            }
        });
        const creds = (yield readData('creds')) || (0, auth_utils_1.initAuthCreds)();
        return {
            state: {
                creds,
                keys: {
                    get: (type, ids) => __awaiter(this, void 0, void 0, function* () {
                        const data = {};
                        if (ids.length === 0)
                            return data;
                        const fullIds = ids.map(id => `${type}-${id}`);
                        try {
                            const rows = yield prisma.whatsAppAuthState.findMany({
                                where: { id: { in: fullIds } }
                            });
                            const rowsMap = {};
                            for (const row of rows) {
                                rowsMap[row.id] = row.value;
                            }
                            for (const id of ids) {
                                const key = `${type}-${id}`;
                                const rowValue = rowsMap[key];
                                if (rowValue) {
                                    let parsed = JSON.parse(rowValue, generics_1.BufferJSON.reviver);
                                    if (type === 'app-state-sync-key' && parsed) {
                                        parsed = baileys_2.proto.Message.AppStateSyncKeyData.fromObject(parsed);
                                    }
                                    data[id] = parsed;
                                }
                            }
                        }
                        catch (error) {
                            console.error('Batch read error:', error);
                        }
                        return data;
                    }),
                    set: (data) => __awaiter(this, void 0, void 0, function* () {
                        for (const category in data) {
                            for (const id in data[category]) {
                                const value = data[category][id];
                                const key = `${category}-${id}`;
                                writeQueue.push(() => __awaiter(this, void 0, void 0, function* () {
                                    if (value) {
                                        yield writeData(value, key);
                                    }
                                    else {
                                        yield removeData(key);
                                    }
                                }));
                            }
                        }
                        processQueue(); // run in background
                    })
                }
            },
            saveCreds: () => __awaiter(this, void 0, void 0, function* () {
                return writeData(creds, 'creds');
            })
        };
    });
}
// Helper to ensure at least one AdminSetting exists
function getSettingsId() {
    return __awaiter(this, void 0, void 0, function* () {
        let setting = yield prisma.adminSetting.findFirst();
        if (!setting) {
            setting = yield prisma.adminSetting.create({ data: {} });
        }
        return setting.id;
    });
}
function connectToWhatsApp() {
    return __awaiter(this, void 0, void 0, function* () {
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
            }
            catch (err) {
                // Ignore
            }
            sock = null;
        }
        try {
            const { state, saveCreds } = yield usePrismaAuthState();
            sock = (0, baileys_1.default)({
                auth: state,
                printQRInTerminal: false,
                logger: (0, pino_1.default)({ level: 'error' })
            });
            sock.ev.on('creds.update', saveCreds);
            sock.ev.on('connection.update', (update) => __awaiter(this, void 0, void 0, function* () {
                var _a, _b;
                const { connection, lastDisconnect, qr } = update;
                const settingsId = yield getSettingsId();
                if (qr) {
                    console.log('\n==================================================================');
                    console.log('SCAN QR CODE BELOW TO CONNECT THE ADMIN WHATSAPP NOTIFICATION BOT:');
                    console.log('==================================================================\n');
                    qrcode_terminal_1.default.generate(qr, { small: true });
                    console.log('\n==================================================================\n');
                    yield prisma.adminSetting.update({
                        where: { id: settingsId },
                        data: { qrCode: qr, whatsappConnected: false }
                    }).catch((err) => {
                        console.error('Failed to save QR code in settings:', err);
                    });
                }
                if (connection === 'close') {
                    isConnected = false;
                    const statusCode = (_b = (_a = lastDisconnect === null || lastDisconnect === void 0 ? void 0 : lastDisconnect.error) === null || _a === void 0 ? void 0 : _a.output) === null || _b === void 0 ? void 0 : _b.statusCode;
                    const shouldReconnect = statusCode !== baileys_1.DisconnectReason.loggedOut;
                    console.log(`WhatsApp connection closed (status code: ${statusCode}). Reconnecting: ${shouldReconnect}`);
                    yield prisma.adminSetting.update({
                        where: { id: settingsId },
                        data: { qrCode: null, whatsappConnected: false }
                    }).catch(() => { });
                    if (shouldReconnect) {
                        reconnectTimeout = setTimeout(() => connectToWhatsApp(), 5000);
                    }
                }
                else if (connection === 'open') {
                    console.log('====================================================');
                    console.log('✅ WHATSAPP NOTIFICATION BOT CONNECTED SUCCESSFULLY!');
                    console.log('====================================================');
                    isConnected = true;
                    yield prisma.adminSetting.update({
                        where: { id: settingsId },
                        data: { qrCode: null, whatsappConnected: true }
                    }).catch(() => { });
                }
            }));
            sock.ev.on('creds.update', saveCreds);
        }
        catch (err) {
            console.error('Failed to initialize Baileys WhatsApp client:', err);
            reconnectTimeout = setTimeout(() => connectToWhatsApp(), 5000);
        }
    });
}
function sendWhatsAppNotification(toPhone, message) {
    return __awaiter(this, void 0, void 0, function* () {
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
            const [result] = yield sock.onWhatsApp(jid);
            if (!result || !result.exists) {
                console.error(`[WhatsApp Error] Number ${cleanPhone} is NOT registered on WhatsApp.`);
                return false;
            }
            yield sock.sendMessage(jid, { text: message });
            console.log(`[WhatsApp Success] Booking notification dispatched to admin JID: ${jid}`);
            return true;
        }
        catch (err) {
            console.error('Error dispatching WhatsApp notification via Baileys:', err);
            return false;
        }
    });
}
function getWhatsAppStatus() {
    return isConnected;
}
function disconnectWhatsApp() {
    return __awaiter(this, void 0, void 0, function* () {
        if (sock) {
            try {
                yield sock.logout();
            }
            catch (err) {
                console.error('Error logging out of WhatsApp:', err);
            }
        }
        yield prisma.whatsAppAuthState.deleteMany().catch(() => { });
        const settingsId = yield getSettingsId();
        yield prisma.adminSetting.update({
            where: { id: settingsId },
            data: { qrCode: null, whatsappConnected: false }
        }).catch(() => { });
        isConnected = false;
        sock = null;
    });
}
