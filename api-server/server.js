const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');

const app = express();
const server = http.createServer(app);
const io = socketIO(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

const users = [{ username: 'test', password: '123' }];
const tasks = {}; // { username: [ { id, text, done } ] }

const SECRET = 'supersecret';

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const user = users.find(u => u.username === username && u.password === password);
  if (!user) return res.status(401).send('Invalid credentials');
  const token = jwt.sign({ username }, SECRET, { expiresIn: '1h' });
  res.json({ token });
});

app.get('/api/tasks', (req, res) => {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).send('No token provided');
  try {
    const { username } = jwt.verify(auth.split(' ')[1], SECRET);
    res.json(tasks[username] || []);
  } catch {
    res.status(401).send('Invalid token');
  }
});

app.post('/api/tasks', (req, res) => {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).send('No token provided');
  try {
    const { username } = jwt.verify(auth.split(' ')[1], SECRET);
    const task = req.body;
    if (!tasks[username]) tasks[username] = [];
    // Replace if exists, else push new
    const idx = tasks[username].findIndex(t => t.id === task.id);
    if (idx !== -1) tasks[username][idx] = task;
    else tasks[username].push(task);

    io.to(username).emit('tasks', tasks[username]);
    res.json({ ok: true });
  } catch {
    res.status(401).send('Invalid token');
  }
});

io.on('connection', socket => {
  socket.on('join', username => {
    socket.join(username);
    socket.emit('tasks', tasks[username] || []);
  });
});

server.listen(4000, () => console.log('API server listening on port 4000'));
