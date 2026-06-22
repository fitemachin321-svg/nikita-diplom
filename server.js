const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database/db');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api', (req, res) => {
    res.json({ message: 'API работает' });
});

app.get('/api/categories', async (req, res) => {
    try {
        const categories = await db.getCategories();
        res.json(categories);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/materials', async (req, res) => {
    try {
        const result = await db.getMaterials(req.query);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/materials/:id', async (req, res) => {
    try {
        const material = await db.getMaterialById(req.params.id);
        res.json(material);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, async () => {
    console.log('✅ Сервер запущен на http://localhost:' + PORT);
    try {
        await db.initDatabase();
        console.log('✅ База данных готова');
    } catch (error) {
        console.error('❌ Ошибка БД:', error);
    }
});