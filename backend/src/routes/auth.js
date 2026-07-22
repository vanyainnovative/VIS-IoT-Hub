const express = require('express');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
const db = require('../config/database');
const authService = require('../services/authService');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    // Get user from database
    const [users] = await db.execute(
      'SELECT id, email, password_hash FROM users WHERE email = ?',
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = users[0];

    // Verify password
    const passwordMatch = await authService.comparePassword(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate tokens
    const token = authService.generateToken(user.id);
    const refreshToken = authService.generateRefreshToken(user.id);

    logger.info(`User logged in: ${email}`);

    res.json({
      token,
      refreshToken,
      user: {
        id: user.id,
        email: user.email
      }
    });
  } catch (error) {
    logger.error('Login error:', error.message);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Verify token
router.get('/verify', authMiddleware, async (req, res) => {
  try {
    const [users] = await db.execute(
      'SELECT id, email FROM users WHERE id = ?',
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }

    res.json({ user: users[0] });
  } catch (error) {
    logger.error('Verify error:', error.message);
    res.status(500).json({ error: 'Verification failed' });
  }
});

module.exports = router;
