const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Говорим серверу раздавать файлы из папки public
app.use(express.static(path.join(__dirname, 'public')));

// Настраиваем базу данных (создастся файл chat.db)
const db = new sqlite3.Database('./chat.db');
db.run(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room TEXT, user TEXT, text TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

// Логика реального времени (Socket.io)
io.on('connection', (socket) => {
    console.log('Новый пользователь подключился!');

    // Когда пользователь входит в комнату
    socket.on('join room', (room) => {
        socket.join(room);
        
        // Достаем историю сообщений из базы данных
        db.all("SELECT * FROM messages WHERE room = ? ORDER BY timestamp ASC", [room], (err, rows) => {
            if (!err) socket.emit('chat history', rows);
        });
    });

    // Когда кто-то пишет сообщение
    socket.on('chat message', (data) => {
        const { room, user, text } = data;
        
        // Сохраняем в базу данных
        db.run("INSERT INTO messages (room, user, text) VALUES (?, ?, ?)", [room, user, text], () => {
            // Рассылаем всем, кто в этой комнате
            io.to(room).emit('chat message', { user, text });
        });
    });
});

// Запускаем сервер на 3000 порту
server.listen(3000, () => {
    console.log('Сервер запущен! Открой в браузере ссылку: http://localhost:3000');
});