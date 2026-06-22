const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');
const materialsData = require('../data/materials');

class Database {
    constructor() {
        this.db = null;
    }

    async connect() {
        try {
            const fs = require('fs');
            const dbDir = path.join(__dirname, '..');
            if (!fs.existsSync(dbDir)) {
                fs.mkdirSync(dbDir, { recursive: true });
            }

            this.db = await open({
                filename: path.join(dbDir, 'stroymarket.db'),
                driver: sqlite3.Database
            });
            console.log('📁 База данных подключена');
            return this.db;
        } catch (error) {
            console.error('❌ Ошибка подключения к БД:', error);
            throw error;
        }
    }

    async initDatabase() {
        try {
            if (!this.db) {
                await this.connect();
            }

            // Создаем таблицу с новыми полями
            await this.db.exec(`
                CREATE TABLE IF NOT EXISTS materials (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    price REAL NOT NULL,
                    old_price REAL,
                    unit TEXT,
                    image TEXT,
                    rating REAL,
                    reviews INTEGER,
                    location TEXT,
                    brand TEXT,
                    description TEXT,
                    in_stock BOOLEAN,
                    seller TEXT,
                    seller_rating REAL,
                    seller_phone TEXT,
                    seller_site TEXT,
                    delivery TEXT,
                    payment TEXT,
                    sku TEXT,
                    product_url TEXT
                )
            `);

            // Добавляем колонки если их нет
            const tableInfo = await this.db.all("PRAGMA table_info(materials)");
            const columns = tableInfo.map(col => col.name);
            
            if (!columns.includes('sku')) {
                await this.db.exec('ALTER TABLE materials ADD COLUMN sku TEXT');
                console.log('✅ Добавлена колонка sku');
            }
            if (!columns.includes('product_url')) {
                await this.db.exec('ALTER TABLE materials ADD COLUMN product_url TEXT');
                console.log('✅ Добавлена колонка product_url');
            }

            const count = await this.db.get('SELECT COUNT(*) as count FROM materials');
            
            if (count.count === 0) {
                console.log('📦 База данных пуста, заполняем данными...');
                await this.insertMaterials();
                console.log(`✅ Добавлено ${materialsData.length} материалов`);
            } else {
                console.log(`📊 В базе данных уже есть ${count.count} материалов`);
            }

            // Создаем индексы
            await this.db.exec(`
                CREATE INDEX IF NOT EXISTS idx_category ON materials(category);
                CREATE INDEX IF NOT EXISTS idx_price ON materials(price);
                CREATE INDEX IF NOT EXISTS idx_rating ON materials(rating DESC);
                CREATE INDEX IF NOT EXISTS idx_sku ON materials(sku);
            `);

        } catch (error) {
            console.error('❌ Ошибка инициализации БД:', error);
            throw error;
        }
    }

    async insertMaterials() {
        const allMaterials = materialsData;
        
        const insertStmt = await this.db.prepare(`
            INSERT INTO materials (
                name, category, price, old_price, unit, image, rating, reviews,
                location, brand, description, in_stock, seller,
                seller_rating, seller_phone, seller_site, delivery, payment, sku, product_url
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        try {
            for (const m of allMaterials) {
                await insertStmt.run(
                    m.name, m.category, m.price, m.old_price || null, m.unit, 
                    m.image, m.rating, m.reviews, m.location, m.brand, 
                    m.description, m.in_stock ? 1 : 0, m.seller,
                    m.seller_rating, m.seller_phone, m.seller_site, 
                    m.delivery, m.payment, m.sku || null, m.product_url || null
                );
            }
        } catch (error) {
            console.error('❌ Ошибка вставки данных:', error);
            throw error;
        } finally {
            await insertStmt.finalize();
        }
    }

    async getCategories() {
        if (!this.db) await this.connect();
        return await this.db.all('SELECT DISTINCT category FROM materials ORDER BY category');
    }

    async getMaterials(filters = {}) {
        if (!this.db) await this.connect();

        try {
            let query = 'SELECT * FROM materials WHERE 1=1';
            const params = [];

            if (filters.category && filters.category !== 'all') {
                query += ' AND category = ?';
                params.push(filters.category);
            }

            if (filters.search) {
                query += ' AND (name LIKE ? OR description LIKE ? OR sku LIKE ?)';
                params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
            }

            if (filters.minPrice && filters.minPrice !== '') {
                query += ' AND price >= ?';
                params.push(parseFloat(filters.minPrice));
            }

            if (filters.maxPrice && filters.maxPrice !== '') {
                query += ' AND price <= ?';
                params.push(parseFloat(filters.maxPrice));
            }

            if (filters.inStock === 'true') {
                query += ' AND in_stock = 1';
            }

            const sort = filters.sort || 'rating';
            switch(sort) {
                case 'price_asc':
                    query += ' ORDER BY price ASC';
                    break;
                case 'price_desc':
                    query += ' ORDER BY price DESC';
                    break;
                case 'name':
                    query += ' ORDER BY name ASC';
                    break;
                default:
                    query += ' ORDER BY rating DESC, price ASC';
            }

            const page = parseInt(filters.page) || 1;
            const limit = parseInt(filters.limit) || 12;
            const offset = (page - 1) * limit;
            
            let countQuery = 'SELECT COUNT(*) as total FROM materials WHERE 1=1';
            let countParams = [];
            
            if (filters.category && filters.category !== 'all') {
                countQuery += ' AND category = ?';
                countParams.push(filters.category);
            }
            if (filters.search) {
                countQuery += ' AND (name LIKE ? OR description LIKE ? OR sku LIKE ?)';
                countParams.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
            }
            if (filters.minPrice && filters.minPrice !== '') {
                countQuery += ' AND price >= ?';
                countParams.push(parseFloat(filters.minPrice));
            }
            if (filters.maxPrice && filters.maxPrice !== '') {
                countQuery += ' AND price <= ?';
                countParams.push(parseFloat(filters.maxPrice));
            }
            if (filters.inStock === 'true') {
                countQuery += ' AND in_stock = 1';
            }
            
            const totalResult = await this.db.get(countQuery, countParams);
            const total = totalResult ? totalResult.total : 0;

            query += ' LIMIT ? OFFSET ?';
            params.push(limit, offset);

            const materials = await this.db.all(query, params);
            
            return {
                materials,
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            };
        } catch (error) {
            console.error('Ошибка в getMaterials:', error);
            return {
                materials: [],
                total: 0,
                page: 1,
                totalPages: 0
            };
        }
    }

    async getMaterialById(id) {
        if (!this.db) await this.connect();
        return await this.db.get('SELECT * FROM materials WHERE id = ?', id);
    }

    async close() {
        if (this.db) {
            await this.db.close();
            this.db = null;
        }
    }
}

module.exports = new Database();