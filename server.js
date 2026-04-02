const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const cors = require('cors');

const app = express();
const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        const uploadPath = path.join(__dirname, 'public', 'uploads');
        await fs.mkdir(uploadPath, { recursive: true });
        cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

async function readData() {
    try {
        const data = await fs.readFile(DATA_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        if (error.code === 'ENOENT') {
            await fs.writeFile(DATA_FILE, JSON.stringify({ records: [] }));
            return { records: [] };
        }
        throw error;
    }
}

async function writeData(data) {
    await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}

readData(); // Initialize ensuring the file exists

function getJSTParts() {
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Tokyo',
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric',
        hourCycle: 'h23' // safe hour format
    });
    const parts = formatter.formatToParts(new Date());
    const p = {};
    parts.forEach(({ type, value }) => p[type] = value);
    return {
        year: parseInt(p.year, 10),
        month: parseInt(p.month, 10),
        day: parseInt(p.day, 10),
        hour: parseInt(p.hour, 10) % 24, // in case some environment still gives 24
        minute: parseInt(p.minute, 10),
        second: parseInt(p.second, 10)
    };
}

function calculateTargetMonth(jstParts) {
    let targetYear = jstParts.year;
    let targetMonth = jstParts.month;

    // 毎月19日締め、20日開始のルール
    if (jstParts.day >= 20) {
        targetMonth += 1;
        if (targetMonth > 12) {
            targetMonth = 1;
            targetYear += 1;
        }
    }

    let startYear = targetMonth === 1 ? targetYear - 1 : targetYear;
    let startMonth = targetMonth === 1 ? 12 : targetMonth - 1;

    return {
        targetMonthLabel: `${targetYear}年${targetMonth}月分`,
        targetMonthStart: `${startYear}-${String(startMonth).padStart(2, '0')}-20`,
        targetMonthEnd: `${targetYear}-${String(targetMonth).padStart(2, '0')}-19`
    };
}

function getJSTIsoString(jstParts) {
    const y = jstParts.year;
    const m = String(jstParts.month).padStart(2, '0');
    const d = String(jstParts.day).padStart(2, '0');
    const h = String(jstParts.hour).padStart(2, '0');
    const min = String(jstParts.minute).padStart(2, '0');
    const s = String(jstParts.second).padStart(2, '0');
    return `${y}-${m}-${d}T${h}:${min}:${s}+09:00`;
}

// Routes
app.get('/api/records', async (req, res) => {
    try {
        const data = await readData();
        // Return latest first
        const sorted = data.records.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        res.json(sorted);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Data fetch failed' });
    }
});

app.post('/api/records', upload.single('photo'), async (req, res) => {
    try {
        const { amount } = req.body;
        if (!amount || isNaN(parseInt(amount, 10))) {
            return res.status(400).json({ error: 'Valid amount is required' });
        }

        const data = await readData();
        const jstParts = getJSTParts();
        const jstIso = getJSTIsoString(jstParts);
        const { targetMonthLabel, targetMonthStart, targetMonthEnd } = calculateTargetMonth(jstParts);

        const newRecord = {
            id: Date.now().toString(),
            createdAt: jstIso,
            amount: parseInt(amount, 10),
            photoUrl: req.file ? `/uploads/${req.file.filename}` : null,
            targetMonthLabel,
            targetMonthStart,
            targetMonthEnd,
            updatedAt: jstIso
        };

        data.records.push(newRecord);
        await writeData(data);
        res.status(201).json(newRecord);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Record creation failed' });
    }
});

app.put('/api/records/:id', upload.single('photo'), async (req, res) => {
    try {
        const { id } = req.params;
        const { amount } = req.body;
        const data = await readData();
        const recordIndex = data.records.findIndex(r => r.id === id);

        if (recordIndex === -1) {
            return res.status(404).json({ error: 'Not found' });
        }

        const record = data.records[recordIndex];

        if (amount && !isNaN(parseInt(amount, 10))) {
            record.amount = parseInt(amount, 10);
        }

        const jstParts = getJSTParts();
        record.updatedAt = getJSTIsoString(jstParts);

        if (req.file) {
            record.photoUrl = `/uploads/${req.file.filename}`;
        }

        await writeData(data);
        res.json(record);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Record update failed' });
    }
});

app.delete('/api/records/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const data = await readData();
        const initialLength = data.records.length;
        data.records = data.records.filter(r => r.id !== id);

        if (data.records.length === initialLength) {
            return res.status(404).json({ error: 'Not found' });
        }

        await writeData(data);
        res.status(204).send();
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Record deletion failed' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
