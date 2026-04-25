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

// Настраиваем базу данных
const db = new sqlite3.Database('./chat.db');
db.run(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room TEXT, user TEXT, text TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

// Функция для рассылки списка комнат всем пользователям
function broadcastRooms() {
    db.all("SELECT DISTINCT room FROM messages", [], (err, rows) => {
        if (!err) {
            const rooms = rows.map(r => r.room);
            if (!rooms.includes('general')) rooms.unshift('general'); // general всегда есть
            io.emit('room list', rooms);
        }
    });
}

// Логика реального времени (Socket.io)
io.on('connection', (socket) => {
    console.log('Новый пользователь подключился!');
    
    // Сразу при подключении отправляем список комнат
    broadcastRooms();

    // Когда пользователь входит в комнату
    socket.on('join room', (newRoom) => {
        // СНАЧАЛА выходим из всех старых комнат, чтобы сообщения не дублировались
        Array.from(socket.rooms).forEach(room => {
            if (room !== socket.id) socket.leave(room); 
        });
        
        // Затем заходим в новую
        socket.join(newRoom);
        
        // Достаем историю сообщений именно для этой комнаты
        db.all("SELECT * FROM messages WHERE room = ? ORDER BY timestamp ASC", [newRoom], (err, rows) => {
            if (!err) socket.emit('chat history', rows);
        });
    });

    // Когда кто-то пишет сообщение
    socket.on('chat message', (data) => {
        const { room, user, text } = data;
        
        // Сохраняем в базу данных
        db.run("INSERT INTO messages (room, user, text) VALUES (?, ?, ?)", [room, user, text], function(err) {
            if (!err) {
                // Рассылаем всем, кто в этой комнате
                io.to(room).emit('chat message', { user, text });
                // Обновляем список комнат у всех (если создали новую)
                broadcastRooms();
            }
        });
    });
});

// Запускаем сервер на 3000 порту
server.listen(3000, () => {
    console.log('Сервер запущен! Открой в браузере ссылку: http://localhost:3000');
});