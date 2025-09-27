import { parentPort, workerData } from 'worker_threads';

const { board } = workerData;
const ROWS = 6;
const COLS = 7;
const PLAYER = 1;
const CPU = 2;
const DEPTH_LIMIT = 6; // Look 6 moves ahead

// Check if a column is valid (not full)
function isValidMove(board, col) {
  return board[0][col] === 0;
}

// Drop a disc in the column and return the row where it lands
function makeMove(board, col, player) {
  const newBoard = board.map(row => [...row]);
  for (let row = ROWS - 1; row >= 0; row--) {
    if (newBoard[row][col] === 0) {
      newBoard[row][col] = player;
      return { board: newBoard, row };
    }
  }
  return { board: newBoard, row: -1 };
}

// Check for a win (same logic as server.js but returns only boolean)
function checkWin(board, player) {
  // Horizontal
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS - 3; col++) {
      if (
        board[row][col] === player &&
        board[row][col + 1] === player &&
        board[row][col + 2] === player &&
        board[row][col + 3] === player
      ) return true;
    }
  }

  // Vertical
  for (let row = 0; row < ROWS - 3; row++) {
    for (let col = 0; col < COLS; col++) {
      if (
        board[row][col] === player &&
        board[row + 1][col] === player &&
        board[row + 2][col] === player &&
        board[row + 3][col] === player
      ) return true;
    }
  }

  // Diagonal Right
  for (let row = 0; row < ROWS - 3; row++) {
    for (let col = 0; col < COLS - 3; col++) {
      if (
        board[row][col] === player &&
        board[row + 1][col + 1] === player &&
        board[row + 2][col + 2] === player &&
        board[row + 3][col + 3] === player
      ) return true;
    }
  }

  // Diagonal Left
  for (let row = 0; row < ROWS - 3; row++) {
    for (let col = 3; col < COLS; col++) {
      if (
        board[row][col] === player &&
        board[row + 1][col - 1] === player &&
        board[row + 2][col - 2] === player &&
        board[row + 3][col - 3] === player
      ) return true;
    }
  }

  return false;
}

// Check if the board is full
function isBoardFull(board) {
  return board.every(row => row.every(cell => cell !== 0));
}

// Heuristic evaluation for non-winning positions
function evaluateBoard(board) {
  let score = 0;

  // Check for 2 or 3 in a row (potential wins)
  const directions = [
    { dr: 0, dc: 1 }, // Horizontal
    { dr: 1, dc: 0 }, // Vertical
    { dr: 1, dc: 1 }, // Diagonal Right
    { dr: 1, dc: -1 } // Diagonal Left
  ];

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      for (const { dr, dc } of directions) {
        let cpuCount = 0;
        let playerCount = 0;
        let emptyCount = 0;

        // Check a line of 4 positions
        for (let i = 0; i < 4; i++) {
          const r = row + i * dr;
          const c = col + i * dc;
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS) {
            cpuCount = 0;
            playerCount = 0;
            break;
          }
          if (board[r][c] === CPU) cpuCount++;
          else if (board[r][c] === PLAYER) playerCount++;
          else emptyCount++;
        }

        // Score based on potential
        if (playerCount === 0 && cpuCount > 0 && cpuCount + emptyCount >= 4) {
          score += cpuCount === 3 ? 5 : cpuCount === 2 ? 2 : 0;
        }
        if (cpuCount === 0 && playerCount > 0 && playerCount + emptyCount >= 4) {
          score -= playerCount === 3 ? 4 : playerCount === 2 ? 1 : 0;
        }
      }
    }
  }

  return score;
}

// Minimax with Alpha-Beta Pruning
function minimax(board, depth, alpha, beta, maximizingPlayer) {
  if (depth === 0 || isBoardFull(board)) {
    return { score: evaluateBoard(board) };
  }

  if (checkWin(board, CPU)) {
    return { score: 10 + depth }; // CPU wins, higher score if sooner
  }
  if (checkWin(board, PLAYER)) {
    return { score: -10 - depth }; // Player wins, lower score if sooner
  }

  if (maximizingPlayer) {
    let maxEval = -Infinity;
    let bestCol = null;

    for (let col = 0; col < COLS; col++) {
      if (!isValidMove(board, col)) continue;
      const { board: newBoard } = makeMove(board, col, CPU);
      const evaluation = minimax(newBoard, depth - 1, alpha, beta, false);
      if (evaluation.score > maxEval) {
        maxEval = evaluation.score;
        bestCol = col;
      }
      alpha = Math.max(alpha, maxEval);
      if (beta <= alpha) break; // Alpha-Beta pruning
    }
    return { score: maxEval, col: bestCol };
  } else {
    let minEval = Infinity;
    let bestCol = null;

    for (let col = 0; col < COLS; col++) {
      if (!isValidMove(board, col)) continue;
      const { board: newBoard } = makeMove(board, col, PLAYER);
      const evaluation = minimax(newBoard, depth - 1, alpha, beta, true);
      if (evaluation.score < minEval) {
        minEval = evaluation.score;
        bestCol = col;
      }
      beta = Math.min(beta, minEval);
      if (beta <= alpha) break; // Alpha-Beta pruning
    }
    return { score: minEval, col: bestCol };
  }
}

// Find the best move for the CPU
function findBestMove(board) {
  // First, check for immediate win or block
  for (let col = 0; col < COLS; col++) {
    if (!isValidMove(board, col)) continue;
    const { board: tempBoard, row } = makeMove(board, col, CPU);
    if (row >= 0 && checkWin(tempBoard, CPU)) {
      return col; // Take the win
    }
  }

  for (let col = 0; col < COLS; col++) {
    if (!isValidMove(board, col)) continue;
    const { board: tempBoard, row } = makeMove(board, col, PLAYER);
    if (row >= 0 && checkWin(tempBoard, PLAYER)) {
      const { board: blockBoard } = makeMove(board, col, CPU);
      if (!checkWin(blockBoard, PLAYER)) {
        return col; // Block player's win
      }
    }
  }

  // Use Minimax to find the best move
  const result = minimax(board, DEPTH_LIMIT, -Infinity, Infinity, true);
  return result.col !== null ? result.col : getRandomMove(board);
}

// Fallback to random move if needed
function getRandomMove(board) {
  const validCols = [];
  for (let col = 0; col < COLS; col++) {
    if (isValidMove(board, col)) validCols.push(col);
  }
  return validCols[Math.floor(Math.random() * validCols.length)];
}

// Get the CPU's move
const bestMove = findBestMove(board);
parentPort.postMessage(bestMove);