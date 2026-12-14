const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const Razorpay = require('razorpay');
const crypto = require('crypto');

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

// --- MONGODB CONNECTION ---
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB Connected ✅'))
  .catch((err) => console.log('MongoDB Error:', err));

// --- SCHEMAS ---

const UserSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});
const User = mongoose.model('User', UserSchema);

const ExpertSchema = new mongoose.Schema({
  name: { type: String, required: true },
  role: { type: String, required: true },
  specialty: String,
  languages: { type: String, default: 'Hindi, English' },
  experience: { type: String, default: '3+ Years' },
  rating: { type: Number, default: 4.8 },
  pricePerSession: { type: Number, required: true },
  isOnline: { type: Boolean, default: true },
  bio: String,
  createdAt: { type: Date, default: Date.now },
});
const Expert = mongoose.model('Expert', ExpertSchema);


const BookingSchema = new mongoose.Schema({
  userNickname: String,
  expertId: String,
  expertName: String,
  type: { type: String, enum: ['chat', 'call'], default: 'chat' },
  amount: Number,
  status: { type: String, default: 'paid' },
  roomId: String,
  createdAt: { type: Date, default: Date.now },
});
const Booking = mongoose.model('Booking', BookingSchema);

const MessageSchema = new mongoose.Schema({
  roomId: String,
  sender: String,
  text: String,
  createdAt: { type: Date, default: Date.now },
});
const ChatMessage = mongoose.model('ChatMessage', MessageSchema);

// --- 1. FREE AI CHAT ENDPOINT ---
const SYSTEM_PROMPT = `
Tum "AI Saathi" ho, MARGDARSHAN app ka ek empathetic aur calm mental support assistant.
Rules:
1. Hamesha simple Hindi ya Hinglish me baat karo.
2. User ko judge mat karo, unki feelings validate karo aur chhote practical steps do.
3. Jawab chhota aur readable rakho (3-5 lines max).
4. Agar user bahut zyada pareshan lage, toh politely suggest karo ki wo app me "Verified Sarathi" se 1-on-1 baat kar sakte hain.
5. Agar user self-harm ya suicide ki baat kare, toh turant pyaar se Tele-MANAS helpline (14416) par call karne ko bolo.
`;

app.post('/api/ai-chat', async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    if (!message) return res.status(400).json({ error: 'Message is required' });

    if (!process.env.GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY missing in .env!');
      return res.json({ reply: 'Backend .env me GEMINI_API_KEY missing hai.' });
    }

    // Default greeting hatao aur ensure karo ki history 'user' turn se start ho
    const cleanHistory = history.filter((m) => m.id !== '1').slice(-6);
    while (cleanHistory.length > 0 && cleanHistory[0].sender !== 'user') {
      cleanHistory.shift();
    }

    const contents = [
      ...cleanHistory.map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ];

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Gemini API Error:', JSON.stringify(data, null, 2));
      return res.json({
        reply: `AI Error: ${data?.error?.message || 'API key check karein.'}`,
      });
    }

    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Maaf kijiye, abhi connect nahi ho pa raha hoon.';
    res.json({ reply });
  } catch (err) {
    console.error('AI Server Error:', err);
    res.status(500).json({ error: 'AI server error' });
  }
});

// --- 2. CREATE BOOKING ---
app.post('/api/bookings', async (req, res) => {
  try {
    const { userNickname, expertId, expertName, type, amount } = req.body;
    const roomId = `room_${expertId}_${Date.now()}`;
    const booking = await Booking.create({
      userNickname,
      expertId,
      expertName,
      type,
      amount,
      roomId,
    });
    res.json({ success: true, booking });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Booking failed' });
  }
});

// --- 10. SIGN UP ---
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email aur password zaroori hai' });

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(400).json({ error: 'Ye email pehle se registered hai' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name || `Saathi_${Math.floor(1000 + Math.random() * 9000)}`,
      email: email.toLowerCase(),
      password: hashedPassword,
    });

    const token = jwt.sign({ id: user._id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ success: true, token, user: { id: user._id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ error: 'Signup failed' });
  }
});

// --- 11. LOGIN ---
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(400).json({ error: 'Account nahi mila' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: 'Password galat hai' });

    const token = jwt.sign({ id: user._id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ success: true, token, user: { id: user._id, name: user.name, email: user.email } });
  } catch (err) {
    res.status(500).json({ error: 'Login failed' });
  }
});

// --- 14. GET ALL EXPERTS ---
app.get('/api/experts', async (req, res) => {
  try {
    const experts = await Expert.find().sort({ createdAt: -1 });
    res.json(experts);
  } catch (err) {
    res.status(500).json({ error: 'Experts load nahi hue' });
  }
});

// --- 15. ADD NEW EXPERT ---
app.post('/api/experts', async (req, res) => {
  try {
    const { name, role, specialty, languages, experience, pricePerSession, bio } = req.body;
    if (!name || !role || !pricePerSession) {
      return res.status(400).json({ error: 'Name, Role aur Price zaroori hai' });
    }
    const expert = await Expert.create({
      name,
      role,
      specialty,
      languages: languages || 'Hindi, Hinglish',
      experience: experience || '2+ Years',
      pricePerSession: Number(pricePerSession),
      bio: bio || 'Verified Sarathi on MARGDARSHAN.',
    });
    res.json({ success: true, expert });
  } catch (err) {
    res.status(500).json({ error: 'Expert add nahi hua' });
  }
});

// --- 16. REMOVE EXPERT ---
app.delete('/api/experts/:id', async (req, res) => {
  try {
    await Expert.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Expert delete nahi hua' });
  }
});

// --- 12. GET MY PAID SESSIONS (User ke naam/email se) ---
app.get('/api/my-bookings/:userNickname', async (req, res) => {
  try {
    const bookings = await Booking.find({ userNickname: req.params.userNickname }).sort({ createdAt: -1 });
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ error: 'Sessions load nahi hue' });
  }
});

// --- 13. END SESSION ROUTE (Real-time) ---
app.post('/api/bookings/end/:roomId', async (req, res) => {
  try {
    const updated = await Booking.findOneAndUpdate(
      { roomId: req.params.roomId },
      { status: 'ended' },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Booking nahi mili' });
    }
    // Dono side (User + Expert) ko live bata do ki session end ho gaya
    io.to(req.params.roomId).emit('session_ended', { roomId: req.params.roomId });
    res.json({ success: true, booking: updated });
  } catch (err) {
    console.error('End session error:', err);
    res.status(500).json({ success: false, error: 'Session end nahi hua' });
  }
});

// --- 3. GET ALL BOOKINGS (Expert Dashboard ke liye) ---
app.get('/api/bookings', async (req, res) => {
  try {
    const bookings = await Booking.find().sort({ createdAt: -1 });
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load bookings' });
  }
});

// --- 4. GET CHAT HISTORY OF A ROOM ---
app.get('/api/messages/:roomId', async (req, res) => {
  try {
    const messages = await ChatMessage.find({ roomId: req.params.roomId }).sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load messages' });
  }
});

// --- 5. SERVE EXPERT DASHBOARD ---
app.get('/expert', (req, res) => {
  res.sendFile(path.join(__dirname, 'expert.html'));
});

// --- 7. CREATE RAZORPAY ORDER ---
app.post('/api/create-order', async (req, res) => {
  try {
    const { amount } = req.body; // Rupees me
    const order = await razorpay.orders.create({
      amount: amount * 100, // Paise me
      currency: 'INR',
      receipt: `rcpt_${Date.now()}`,
    });
    res.json({ success: true, order, key: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    console.error('Razorpay Order Error:', err);
    res.status(500).json({ error: 'Order creation failed' });
  }
});

// --- 8. VERIFY PAYMENT & CREATE BOOKING ---
app.post('/api/verify-payment', async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      userNickname,
      expertId,
      expertName,
      amount,
    } = req.body;

    const sign = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSign = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(sign)
      .digest('hex');

    if (razorpay_signature !== expectedSign) {
      return res.status(400).json({ success: false, error: 'Invalid payment signature' });
    }

    const roomId = `room_${expertId}_${Date.now()}`;
    const booking = await Booking.create({
      userNickname,
      expertId,
      expertName,
      type: 'chat',
      amount,
      status: 'paid',
      roomId,
    });

    res.json({ success: true, booking });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Verification failed' });
  }
});

// --- 9. SERVE PAYMENT CHECKOUT PAGE ---
app.get('/pay', (req, res) => {
  res.sendFile(path.join(__dirname, 'pay.html'));
});

// --- 6. SOCKET.IO LIVE 1-ON-1 CHAT ---
io.on('connection', (socket) => {
  socket.on('join_room', (roomId) => {
    socket.join(roomId);
  });

  socket.on('send_message', async ({ roomId, sender, text }) => {
    try {
      const savedMsg = await ChatMessage.create({ roomId, sender, text });
      io.to(roomId).emit('receive_message', savedMsg);
    } catch (err) {
      console.error('Message save error:', err);
    }
  });
});

// --- TEST ROUTE ---
app.get('/', (req, res) => res.send('MARGDARSHAN Backend + Socket Running 🚀'));

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));