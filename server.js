/* ═══════════════════════════════════════════════════════════
   DailyPulse — Backend Server
   Express API with sql.js (pure JS SQLite) for affiliate
   products & click tracking
   ═══════════════════════════════════════════════════════════ */

const express = require('express');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──
app.use(express.json());
app.use(express.static(path.join(__dirname))); // Serve static files

// ── Database Setup ──
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const DB_PATH = path.join(dataDir, 'dailypulse.db');

let db; // Will be initialized in startServer()

/**
 * Save the in-memory database to disk.
 */
function persistDB() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

/**
 * Initialize the database: create tables, seed data, and start Express.
 */
async function startServer() {
  const SQL = await initSqlJs();

  // Load existing DB from disk, or create a fresh one
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
    console.log('📂 Loaded existing database from disk');
  } else {
    db = new SQL.Database();
    console.log('🆕 Created new database');
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS affiliate_products (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL,
      description TEXT,
      image_url   TEXT,
      link        TEXT NOT NULL,
      click_count INTEGER DEFAULT 0,
      category    TEXT DEFAULT 'tool',
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS click_logs (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      target_type TEXT NOT NULL,
      target_id   TEXT,
      timestamp   DATETIME DEFAULT CURRENT_TIMESTAMP,
      referrer    TEXT
    );
  `);

  // ── Seed Data (only if table is empty) ──
  const countResult = db.exec('SELECT COUNT(*) AS count FROM affiliate_products');
  const productCount = countResult[0]?.values[0]?.[0] || 0;

  if (productCount === 0) {
    const seedProducts = [
      {
        title: 'Notion',
        description: 'All-in-one workspace for notes, docs, wikis, and project management. The ultimate productivity command center.',
        image_url: 'https://upload.wikimedia.org/wikipedia/commons/4/45/Notion_app_logo.png',
        link: 'https://www.notion.so/',
        category: 'app'
      },
      {
        title: 'Obsidian',
        description: 'A powerful knowledge base that works on local Markdown files. Build your second brain with bidirectional linking.',
        image_url: 'https://obsidian.md/images/obsidian-logo-gradient.svg',
        link: 'https://obsidian.md/',
        category: 'app'
      },
      {
        title: 'Todoist',
        description: 'The to-do list trusted by 30M+ people. Organize work and life with smart scheduling and natural language input.',
        image_url: 'https://upload.wikimedia.org/wikipedia/commons/2/2b/Todoist_logo.png',
        link: 'https://todoist.com/',
        category: 'app'
      },
      {
        title: 'Focus Bear',
        description: 'Block distractions and build habits with science-backed focus sessions. Designed for ADHD-friendly productivity.',
        image_url: 'https://www.focusbear.io/wp-content/uploads/2023/06/cropped-Focus-Bear-Logo-1.png',
        link: 'https://www.focusbear.io/',
        category: 'tool'
      },
      {
        title: 'Headspace',
        description: 'Meditation and mindfulness made simple. Reduce stress and improve focus with guided sessions and sleep sounds.',
        image_url: 'https://upload.wikimedia.org/wikipedia/commons/4/4a/Headspace_logo.svg',
        link: 'https://www.headspace.com/',
        category: 'wellness'
      },
      {
        title: 'Logitech MX Keys',
        description: 'Premium wireless keyboard with smart backlighting, multi-device flow, and perfect stroke keys for all-day comfort.',
        image_url: 'https://resource.logitechg.com/w_386,ar_1.0,c_limit,f_auto,q_auto,dpr_2.0/d_transparent.gif/content/dam/gaming/en/non-702702702702702702702702702702702702/mx-keys-702702702702702702702702702702702702702702702.png',
        link: 'https://www.logitech.com/en-us/products/keyboards/mx-keys-s.html',
        category: 'hardware'
      }
    ];

    const insertStmt = db.prepare(
      'INSERT INTO affiliate_products (title, description, image_url, link, category) VALUES (?, ?, ?, ?, ?)'
    );

    for (const p of seedProducts) {
      insertStmt.run([p.title, p.description, p.image_url, p.link, p.category]);
    }
    insertStmt.free();

    persistDB();
    console.log('✅ Seeded 6 affiliate products into database');
  }

  // ═══════════════════════════════════════════════════
  // ── API ROUTES ──
  // ═══════════════════════════════════════════════════

  /**
   * GET /api/resources
   * Returns all affiliate products sorted by click_count (most popular first)
   */
  app.get('/api/resources', (req, res) => {
    try {
      const result = db.exec(
        'SELECT id, title, description, image_url, link, click_count, category FROM affiliate_products ORDER BY click_count DESC'
      );

      // Convert sql.js result format to array of objects
      const products = [];
      if (result.length > 0) {
        const columns = result[0].columns;
        for (const row of result[0].values) {
          const obj = {};
          columns.forEach((col, i) => { obj[col] = row[i]; });
          products.push(obj);
        }
      }

      res.json({ success: true, data: products });
    } catch (err) {
      console.error('Error fetching resources:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch resources' });
    }
  });

  /**
   * POST /api/track-click
   * Logs a click event and increments product click_count if applicable
   * Body: { type: "affiliate" | "tipjar", targetId: "..." }
   */
  app.post('/api/track-click', (req, res) => {
    try {
      const { type, targetId } = req.body;

      if (!type || !['affiliate', 'tipjar'].includes(type)) {
        return res.status(400).json({ success: false, error: 'Invalid click type. Must be "affiliate" or "tipjar".' });
      }

      // Log the click event
      db.run(
        'INSERT INTO click_logs (target_type, target_id, referrer) VALUES (?, ?, ?)',
        [type, targetId || null, req.get('referer') || null]
      );

      // If affiliate, increment the product's click_count
      if (type === 'affiliate' && targetId) {
        db.run(
          'UPDATE affiliate_products SET click_count = click_count + 1 WHERE id = ?',
          [parseInt(targetId)]
        );
      }

      // Persist changes to disk
      persistDB();

      res.json({ success: true, message: 'Click tracked successfully' });
    } catch (err) {
      console.error('Error tracking click:', err);
      res.status(500).json({ success: false, error: 'Failed to track click' });
    }
  });

  // ── Catch-all: serve index.html for any non-API route ──
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
  });

  // ── Start Server ──
  app.listen(PORT, () => {
    console.log(`
  ╔═══════════════════════════════════════════════╗
  ║   🚀 DailyPulse Server Running               ║
  ║   → http://localhost:${PORT}                    ║
  ║   → API: http://localhost:${PORT}/api/resources ║
  ╚═══════════════════════════════════════════════╝
    `);
  });
}

// ── Boot ──
startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
  if (db) {
    persistDB();
    db.close();
  }
  console.log('\n💤 Database saved & closed. Server shut down gracefully.');
  process.exit(0);
});
