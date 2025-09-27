import express from 'express';
import { Worker } from 'worker_threads';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

let board = initializeBoard();
let gameState = { over: false, winner: null }; // Track game state
const moveHistory = [];

function initializeBoard() {
  return Array(6).fill().map(() => Array(7).fill(0));
}

function checkWin(board, player) {
  const winningCells = [];

  // Horizontal Check
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      if (
        board[row][col] === player &&
        board[row][col + 1] === player &&
        board[row][col + 2] === player &&
        board[row][col + 3] === player
      ) {
        winningCells.push(row * 7 + col, row * 7 + col + 1, row * 7 + col + 2, row * 7 + col + 3);
        return { win: true, cells: winningCells };
      }
    }
  }

  // Vertical Check
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 7; col++) {
      if (
        board[row][col] === player &&
        board[row + 1][col] === player &&
        board[row + 2][col] === player &&
        board[row + 3][col] === player
      ) {
        winningCells.push(row * 7 + col, (row + 1) * 7 + col, (row + 2) * 7 + col, (row + 3) * 7 + col);
        return { win: true, cells: winningCells };
      }
    }
  }

  // Diagonal Right Check
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      if (
        board[row][col] === player &&
        board[row + 1][col + 1] === player &&
        board[row + 2][col + 2] === player &&
        board[row + 3][col + 3] === player
      ) {
        winningCells.push(row * 7 + col, (row + 1) * 7 + (col + 1), (row + 2) * 7 + (col + 2), (row + 3) * 7 + (col + 3));
        return { win: true, cells: winningCells };
      }
    }
  }

  // Diagonal Left Check
  for (let row = 0; row < 3; row++) {
    for (let col = 3; col < 7; col++) {
      if (
        board[row][col] === player &&
        board[row + 1][col - 1] === player &&
        board[row + 2][col - 2] === player &&
        board[row + 3][col - 3] === player
      ) {
        winningCells.push(row * 7 + col, (row + 1) * 7 + (col - 1), (row + 2) * 7 + (col - 2), (row + 3) * 7 + (col - 3));
        return { win: true, cells: winningCells };
      }
    }
  }

  return { win: false, cells: [] };
}

function isBoardFull(board) {
  return board.every(row => row.every(cell => cell !== 0));
}

app.post('/api/move', async (req, res, next) => {
  try {
    if (gameState.over) {
      return res.status(400).json({ error: 'Game is over' });
    }

    const { col } = req.body;
    if (!Number.isInteger(col) || col < 0 || col > 6) {
      return res.status(400).json({ error: 'Invalid column' });
    }

    let row = 5;
    while (row >= 0 && board[row][col] !== 0) row--;
    if (row < 0) return res.status(400).json({ error: 'Column full' });

    board[row][col] = 1;
    moveHistory.push({ player: 1, row, col });
    let winner = null;
    let winningCells = [];

    const playerWin = checkWin(board, 1);
    if (playerWin.win) {
      winner = 'Player';
      winningCells = playerWin.cells;
      gameState = { over: true, winner };
    } else if (isBoardFull(board)) {
      winner = 'draw';
      gameState = { over: true, winner };
    } else {
      const cpuCol = await new Promise((resolve, reject) => {
        const worker = new Worker(path.join(__dirname, 'aiWorker.js'), {
          workerData: { board: JSON.parse(JSON.stringify(board)) }
        });
        worker.on('message', resolve);
        worker.on('error', reject);
        worker.on('exit', (code) => {
          if (code !== 0) reject(new Error(`Worker stopped with exit code ${code}`));
        });
      });
      row = 5;
      while (row >= 0 && board[row][cpuCol] !== 0) row--;
      if (row >= 0) {
        board[row][cpuCol] = 2;
        moveHistory.push({ player: 2, row, col: cpuCol });
        const cpuWin = checkWin(board, 2);
        if (cpuWin.win) {
          winner = 'CPU';
          winningCells = cpuWin.cells;
          gameState = { over: true, winner };
        } else if (isBoardFull(board)) {
          winner = 'draw';
          gameState = { over: true, winner };
        }
      }
    }

    res.json({ board, winner, winningCells });
  } catch (error) {
    next(error);
  }
});

app.get('/api/reset', (req, res) => {
  board = initializeBoard();
  gameState = { over: false, winner: null };
  moveHistory.length = 0;
  res.json({ board });
});

app.listen(3000, () => {
  console.log('Server running on port 3000');
});