"use strict";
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
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const client_1 = require("@prisma/client");
const bcrypt_1 = __importDefault(require("bcrypt"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const whatsapp_1 = require("./whatsapp");
dotenv_1.default.config();
const app = (0, express_1.default)();
const prisma = new client_1.PrismaClient();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret_thulir_key_2026';
const CF_APP_ID = process.env.CASHFREE_APP_ID || 'TEST123456';
const CF_SECRET = process.env.CASHFREE_SECRET_KEY || 'TEST_SECRET';
const CF_URL = process.env.CASHFREE_ENV === 'production'
    ? 'https://api.cashfree.com/pg/orders'
    : 'https://sandbox.cashfree.com/pg/orders';
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// Serve uploaded files statically
app.use('/uploads', express_1.default.static(path_1.default.join(__dirname, '../uploads')));
// Configure Multer for file uploads (Memory Storage for Database Storage)
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage() });
// Auth Middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null)
        return res.status(401).json({ error: 'Unauthorized' });
    jsonwebtoken_1.default.verify(token, JWT_SECRET, (err, user) => {
        if (err)
            return res.status(403).json({ error: 'Forbidden' });
        req.user = user;
        next();
    });
};
// --- AUTH ROUTES ---
app.post('/api/auth/login', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { username, password } = req.body;
    try {
        const user = yield prisma.user.findUnique({ where: { username } });
        if (!user) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }
        const passwordMatch = yield bcrypt_1.default.compare(password, user.passwordHash);
        if (!passwordMatch) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }
        const token = jsonwebtoken_1.default.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, username: user.username });
    }
    catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
}));
// --- UPLOAD & GALLERY ROUTES ---
app.post('/api/upload', authenticateToken, upload.single('image'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    try {
        const newImage = yield prisma.image.create({
            data: {
                data: Buffer.from(req.file.buffer),
                mimeType: req.file.mimetype,
            }
        });
        const fileUrl = `${req.protocol}://${req.get('host')}/api/images/${newImage.id}`;
        res.json({ url: fileUrl });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to upload image to database' });
    }
}));
app.get('/api/images/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const image = yield prisma.image.findUnique({ where: { id } });
        if (!image) {
            return res.status(404).send('Not found');
        }
        res.set('Content-Type', image.mimeType);
        res.set('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year
        res.send(image.data);
    }
    catch (error) {
        res.status(500).send('Error loading image');
    }
}));
app.get('/api/gallery', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const images = yield prisma.image.findMany({
            orderBy: { createdAt: 'desc' },
            select: { id: true }
        });
        const urls = images.map(img => `${req.protocol}://${req.get('host')}/api/images/${img.id}`);
        res.json(urls);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to read gallery from database' });
    }
}));
app.delete('/api/gallery/:id', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        yield prisma.image.delete({ where: { id } });
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to delete file' });
    }
}));
// --- TREATMENT ITEM ROUTES ---
app.get('/api/treatment-items', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const items = yield prisma.treatmentItem.findMany({
            orderBy: { createdAt: 'desc' }
        });
        res.json(items);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch treatment items' });
    }
}));
app.post('/api/treatment-items', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { title, desc, image, category } = req.body;
        const newItem = yield prisma.treatmentItem.create({
            data: { title, desc, image, category }
        });
        res.status(201).json(newItem);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to create treatment item' });
    }
}));
app.put('/api/treatment-items/:id', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const { title, desc, image, category } = req.body;
        const updatedItem = yield prisma.treatmentItem.update({
            where: { id },
            data: { title, desc, image, category }
        });
        res.json(updatedItem);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update treatment item' });
    }
}));
app.delete('/api/treatment-items/:id', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        yield prisma.treatmentItem.delete({ where: { id } });
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to delete treatment item' });
    }
}));
// --- PRODUCT ROUTES ---
app.get('/api/products', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const products = yield prisma.product.findMany({
            include: { reviews: true }
        });
        res.json(products);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch products' });
    }
}));
app.get('/api/products/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const product = yield prisma.product.findUnique({
            where: { id },
            include: { reviews: true }
        });
        if (!product)
            return res.status(404).json({ error: 'Product not found' });
        res.json(product);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch product' });
    }
}));
app.post('/api/products', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { title, tag, price, mrp, desc, image, specifications } = req.body;
        const newProduct = yield prisma.product.create({
            data: { title, tag, price, mrp, desc, image, specifications }
        });
        res.status(201).json(newProduct);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to create product' });
    }
}));
app.put('/api/products/:id', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const { title, tag, price, mrp, desc, image, specifications } = req.body;
        const updatedProduct = yield prisma.product.update({
            where: { id },
            data: { title, tag, price, mrp, desc, image, specifications }
        });
        res.json(updatedProduct);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update product' });
    }
}));
app.delete('/api/products/:id', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        yield prisma.product.delete({ where: { id } });
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to delete product' });
    }
}));
// --- PRODUCT REVIEWS ROUTES ---
app.get('/api/products/:id/reviews', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const reviews = yield prisma.review.findMany({
            where: { productId: id },
            orderBy: { createdAt: 'desc' }
        });
        res.json(reviews);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch reviews' });
    }
}));
app.post('/api/products/:id/reviews', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const { name, rating, comment } = req.body;
        const newReview = yield prisma.review.create({
            data: {
                productId: id,
                name,
                rating: Number(rating),
                comment
            }
        });
        res.status(201).json(newReview);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to submit review' });
    }
}));
// --- APPOINTMENT ROUTES ---
app.post('/api/appointments', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { name, phone, age, treatment, concern, date, slot } = req.body;
        const appointment = yield prisma.appointment.create({
            data: { name, phone, age, treatment, concern, date: new Date(date), slot }
        });
        // WhatsApp Notification
        const adminPhone = '9842144342'; // Hardcoded default from Layout.tsx
        const dateStr = new Date(date).toLocaleDateString();
        (0, whatsapp_1.sendWhatsAppNotification)(adminPhone, `🗓️ *NEW APPOINTMENT BOOKED!*\n\n*Name:* ${name}\n*Phone:* ${phone}\n*Treatment:* ${treatment}\n*Date:* ${dateStr}\n*Slot:* ${slot}`);
        res.status(201).json(appointment);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to create appointment' });
    }
}));
app.get('/api/appointments', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const appointments = yield prisma.appointment.findMany({ orderBy: { createdAt: 'desc' } });
        res.json(appointments);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch appointments' });
    }
}));
// --- ORDER ROUTES ---
app.post('/api/orders', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { customerName, phone, email, address, city, pincode, notes, paymentMethod, totalAmount, items } = req.body;
        const order = yield prisma.order.create({
            data: {
                customerName, phone, email, address, city, pincode, notes, paymentMethod, totalAmount,
                items: {
                    create: items.map((item) => ({
                        productId: item.id,
                        quantity: item.qty,
                        price: item.price
                    }))
                }
            },
            include: { items: true }
        });
        // WhatsApp Notification only for COD. Online payments are notified after verification.
        if (paymentMethod === 'cod') {
            const adminPhone = '9842144342';
            const message = `🛒 *NEW ORDER PLACED (COD)!*\n\n*Customer:* ${customerName}\n*Phone:* ${phone}\n*City:* ${city || 'N/A'}\n*Total:* ₹${totalAmount}\n*Payment:* ${paymentMethod}`;
            // Notify Admin
            (0, whatsapp_1.sendWhatsAppNotification)(adminPhone, message);
            // Notify Customer
            const customerMessage = `Hi ${customerName}, your Thulir Healthcare order has been placed successfully!\n\nOrder Total: ₹${totalAmount}\nPayment Method: Cash on Delivery\n\nWe will ship your order shortly. Thank you for choosing Thulir!`;
            (0, whatsapp_1.sendWhatsAppNotification)(phone, customerMessage);
        }
        res.status(201).json(order);
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to create order' });
    }
}));
app.get('/api/orders', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const orders = yield prisma.order.findMany({
            include: { items: true },
            orderBy: { createdAt: 'desc' }
        });
        res.json(orders);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch orders' });
    }
}));
// --- PATIENT ROUTES ---
app.post('/api/patients', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { name, age, place, phone, address, problem, remarks } = req.body;
        const patient = yield prisma.patient.create({
            data: { name, age, place, phone, address, problem, remarks }
        });
        res.status(201).json(patient);
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to save patient data' });
    }
}));
app.get('/api/patients', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const patients = yield prisma.patient.findMany({
            orderBy: { createdAt: 'desc' }
        });
        res.json(patients);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch patients' });
    }
}));
// --- PAYMENT ROUTES ---
app.post('/api/payments/create-cf-order', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { orderId } = req.body;
        const order = yield prisma.order.findUnique({ where: { id: orderId } });
        if (!order)
            return res.status(404).json({ error: 'Order not found' });
        // Cashfree payload
        const payload = {
            order_id: order.id.slice(0, 40), // CF order_id max length is 50
            order_amount: order.totalAmount,
            order_currency: "INR",
            customer_details: {
                customer_id: `cust_${Date.now()}`,
                customer_phone: order.phone || "9999999999",
                customer_name: order.customerName || "Customer"
            },
            order_meta: {
                return_url: `${req.headers.origin || req.protocol + '://' + req.get('host')}/order-success?cf_order_id={order_id}&id=${order.id}`
            }
        };
        const response = yield fetch(CF_URL, {
            method: 'POST',
            headers: {
                'x-client-id': CF_APP_ID,
                'x-client-secret': CF_SECRET,
                'x-api-version': '2023-08-01',
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify(payload)
        });
        const data = yield response.json();
        if (!response.ok) {
            console.error('Cashfree Create Error:', data);
            return res.status(400).json({ error: 'Failed to initialize Cashfree order' });
        }
        yield prisma.order.update({
            where: { id: order.id },
            data: {
                cfOrderId: data.order_id,
                cfPaymentSessionId: data.payment_session_id
            }
        });
        res.json({ payment_session_id: data.payment_session_id });
    }
    catch (error) {
        console.error('Cashfree Error:', error);
        res.status(500).json({ error: 'Failed to create Cashfree session' });
    }
}));
app.post('/api/payments/verify-cf', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { orderId } = req.body;
        const response = yield fetch(`${CF_URL}/${orderId.slice(0, 40)}`, {
            method: 'GET',
            headers: {
                'x-client-id': CF_APP_ID,
                'x-client-secret': CF_SECRET,
                'x-api-version': '2023-08-01'
            }
        });
        const data = yield response.json();
        if (!response.ok) {
            return res.status(400).json({ success: false, error: 'Could not fetch order status' });
        }
        if (data.order_status === 'PAID') {
            const order = yield prisma.order.update({
                where: { id: orderId },
                data: { status: 'PAID' }
            });
            const adminMessage = `💳 *PAYMENT SUCCESSFUL!*\n\n*Customer:* ${order.customerName}\n*Phone:* ${order.phone}\n*Total:* ₹${order.totalAmount}\n*Gateway:* Cashfree`;
            (0, whatsapp_1.sendWhatsAppNotification)('9842144342', adminMessage);
            const customerMessage = `Hi ${order.customerName}, your Thulir Healthcare payment of ₹${order.totalAmount} was successful!\n\nOrder ID: ${order.id.slice(0, 8).toUpperCase()}\n\nWe will ship your order shortly. Thank you!`;
            (0, whatsapp_1.sendWhatsAppNotification)(order.phone, customerMessage);
            res.json({ success: true, order });
        }
        else {
            yield prisma.order.update({
                where: { id: orderId },
                data: { status: 'FAILED' }
            });
            res.status(400).json({ success: false, error: 'Payment not paid' });
        }
    }
    catch (error) {
        console.error('Cashfree Verify Error:', error);
        res.status(500).json({ error: 'Failed to verify payment' });
    }
}));
// --- WHATSAPP ROUTES ---
app.get('/api/whatsapp/settings', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const settings = yield prisma.adminSetting.findFirst();
        const status = (0, whatsapp_1.getWhatsAppStatus)();
        res.json({
            connected: status,
            qrCode: status ? null : settings === null || settings === void 0 ? void 0 : settings.qrCode
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch WhatsApp settings' });
    }
}));
app.post('/api/whatsapp/disconnect', authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        yield (0, whatsapp_1.disconnectWhatsApp)();
        // Force reconnect to generate new QR
        setTimeout(() => (0, whatsapp_1.connectToWhatsApp)(), 1000);
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to disconnect WhatsApp' });
    }
}));
(0, whatsapp_1.connectToWhatsApp)().then(() => {
    app.listen(Number(PORT), '0.0.0.0', () => {
        console.log(`Server running on http://0.0.0.0:${PORT}`);
    });
});
