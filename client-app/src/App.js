import React, { useState, useEffect } from 'react';
import io from 'socket.io-client';
import { getTasks, saveTasks } from './indexedDB';

const SERVER_URL = 'http://localhost:4000';
const socket = io(SERVER_URL);

export default function App() {
  const [username, setUsername] = useState('');
  const [token, setToken] = useState('');
  const [tasks, setTasks] = useState([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  // Load tasks from server or IndexedDB; join socket room if logged in
  useEffect(() => {
    if (token && username) {
      socket.emit('join', username);

      fetch(`${SERVER_URL}/api/tasks`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(res => (res.ok ? res.json() : Promise.reject()))
        .then(serverTasks => {
          setTasks(serverTasks);
          saveTasks(serverTasks);
        })
        .catch(() => {
          // On failure (offline), load from IndexedDB
          getTasks().then(localTasks => setTasks(localTasks));
        });

      socket.on('tasks', updatedTasks => {
        setTasks(updatedTasks);
        saveTasks(updatedTasks);
      });
    } else {
      // Not logged in - load from IndexedDB
      getTasks().then(localTasks => setTasks(localTasks));
    }

    return () => {
      socket.off('tasks');
    };
  }, [token, username]);

  // Handle user login
  const login = async () => {
    if (!username.trim()) {
      setError('Enter username');
      return;
    }
    setError('');
    try {
      const res = await fetch(`${SERVER_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: '123' })
      });
      if (!res.ok) throw new Error('Login failed');
      const data = await res.json();
      setToken(data.token);
    } catch {
      setError('Login failed');
    }
  };

  // Add new task locally and remotely if online
  const addTask = async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const newTask = { id: Date.now(), text: trimmed, done: false };
    const newTasks = [...tasks, newTask];
    setTasks(newTasks);
    setInput('');
    await saveTasks(newTasks);
    if (token) {
      try {
        await fetch(`${SERVER_URL}/api/tasks`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(newTask)
        });
      } catch {
        // Ignore network errors here
      }
    }
  };

  // Toggle completion status locally and remotely
  const toggleDone = async (task) => {
    const updatedTask = { ...task, done: !task.done };
    const updatedTasks = tasks.map(t => (t.id === task.id ? updatedTask : t));
    setTasks(updatedTasks);
    await saveTasks(updatedTasks);
    if (token) {
      try {
        await fetch(`${SERVER_URL}/api/tasks`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(updatedTask)
        });
      } catch {
        // Ignore offline/network errors
      }
    }
  };

  return (
    <div style={{ maxWidth: 600, margin: '2rem auto', fontFamily: 'Arial, sans-serif' }}>
      {!token ? (
        <div>
          <h2>TaskNest Login</h2>
          <input
            type="text"
            placeholder="Username (test)"
            value={username}
            onChange={e => setUsername(e.target.value)}
            style={{ padding: '0.5em', fontSize: '1em' }}
          />
          <button
            onClick={login}
            style={{ marginLeft: 8, padding: '0.5em 1em' }}
          >
            Login
          </button>
          {error && <p style={{ color: 'red' }}>{error}</p>}
          <small>Use username "test" and password "123"</small>
        </div>
      ) : (
        <div>
          <h2>TaskNest To-Do List</h2>
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Add a task"
            style={{ padding: '0.5em', fontSize: '1em', width: '70%' }}
            onKeyDown={e => { if (e.key === 'Enter') addTask(); }}
          />
          <button
            onClick={addTask}
            style={{ padding: '0.5em 1em', marginLeft: 8 }}
          >
            Add
          </button>
          <ul style={{ listStyle: 'none', padding: 0, marginTop: '1rem' }}>
            {tasks.map(task => (
              <li
                key={task.id}
                onClick={() => toggleDone(task)}
                title="Click to toggle complete"
                style={{
                  cursor: 'pointer',
                  userSelect: 'none',
                  padding: '0.5em',
                  marginBottom: '0.3rem',
                  backgroundColor: task.done ? '#d4edda' : '#f8d7da'
                }}
              >
                {task.text} {task.done ? '✔️' : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
