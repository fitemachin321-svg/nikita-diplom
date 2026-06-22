const db = require('./database/db');

async function check() {
    try {
        await db.initDatabase();
        
        // Проверяем количество записей
        const result = await db.db.get('SELECT COUNT(*) as count FROM materials');
        console.log('📊 Количество материалов в БД:', result.count);
        
        // Получаем все категории
        const categories = await db.db.all('SELECT DISTINCT category FROM materials');
        console.log('📁 Категории:', categories.map(c => c.category));
        
        // Получаем первые 5 товаров
        const materials = await db.db.all('SELECT id, name, price FROM materials LIMIT 5');
        console.log('🛍️ Первые 5 товаров:');
        materials.forEach(m => {
            console.log(`   - ${m.name} (${m.price} ₽)`);
        });
        
        await db.close();
    } catch (error) {
        console.error('❌ Ошибка:', error.message);
    }
}

check();
