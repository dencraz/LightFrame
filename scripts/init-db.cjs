const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

const database = process.env.DB_NAME || 'lightframe';
if (!/^[a-zA-Z0-9_]+$/.test(database)) {
  throw new Error('DB_NAME может содержать только латинские буквы, цифры и подчёркивания.');
}

async function runSqlFile(connection, filename) {
  const content = fs.readFileSync(path.join(projectRoot, 'server', 'db', filename), 'utf8');
  const statements = content
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) await connection.query(statement);
}

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: false,
  });

  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await connection.changeUser({ database });
    const [tables] = await connection.query('SHOW TABLES');

    if (!tables.length) {
      console.log(`Создаю таблицы в базе ${database}…`);
      await runSqlFile(connection, 'schema.sql');
      await runSqlFile(connection, 'data.sql');
      console.log('Схема и начальные записи загружены.');
    } else {
      const [users] = await connection.query("SHOW TABLES LIKE 'users'");
      if (!users.length) {
        throw new Error(`В базе ${database} уже есть таблицы, но нет users. Инициализация остановлена, чтобы не затронуть существующие данные.`);
      }
      console.log(`База ${database} уже содержит таблицы; существующие данные сохранены.`);
    }

    console.log(`База данных готова: ${database}`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`Не удалось подготовить базу данных: ${error.message}`);
  process.exitCode = 1;
});
