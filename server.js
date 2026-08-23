/* -----------------------------------------------------------
   DailyPulse - Backend Server
   Express API with sql.js (pure JS SQLite) for affiliate
   products & click tracking
   ----------------------------------------------------------- */

const express = require('express');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const app = express();
const PORT = process.env.PORT || 3000;

// -- Middleware --
app.use(express.json());
app.use(express.static(path.join(__dirname))); // Serve static files

// -- Database Setup --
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
    console.log('Loaded existing database from disk');
  } else {
    db = new SQL.Database();
    console.log('Created new database');
  }

  // Create tables (expanded schema)
  db.run(`
    CREATE TABLE IF NOT EXISTS affiliate_products (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      title         TEXT NOT NULL,
      description   TEXT,
      image_url     TEXT,
      link          TEXT NOT NULL,
      click_count   INTEGER DEFAULT 0,
      category      TEXT DEFAULT 'tool',
      badge         TEXT DEFAULT NULL,
      rating        REAL DEFAULT NULL,
      price         TEXT DEFAULT NULL,
      why_we_love   TEXT DEFAULT NULL,
      cta_text      TEXT DEFAULT 'View Product',
      is_featured   INTEGER DEFAULT 0,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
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

  db.run(`
    CREATE TABLE IF NOT EXISTS tip_clicks (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      tier      TEXT DEFAULT 'coffee',
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // -- Migrate existing DB: add new columns if missing --
  try { db.run('ALTER TABLE affiliate_products ADD COLUMN badge TEXT DEFAULT NULL'); } catch (e) { /* already exists */ }
  try { db.run('ALTER TABLE affiliate_products ADD COLUMN rating REAL DEFAULT NULL'); } catch (e) { /* already exists */ }
  try { db.run('ALTER TABLE affiliate_products ADD COLUMN price TEXT DEFAULT NULL'); } catch (e) { /* already exists */ }
  try { db.run('ALTER TABLE affiliate_products ADD COLUMN why_we_love TEXT DEFAULT NULL'); } catch (e) { /* already exists */ }
  try { db.run("ALTER TABLE affiliate_products ADD COLUMN cta_text TEXT DEFAULT 'View Product'"); } catch (e) { /* already exists */ }
  try { db.run('ALTER TABLE affiliate_products ADD COLUMN is_featured INTEGER DEFAULT 0'); } catch (e) { /* already exists */ }

  // -- Seed Data (only if table is empty) --
  const countResult = db.exec('SELECT COUNT(*) AS count FROM affiliate_products');
  const productCount = countResult[0]?.values[0]?.[0] || 0;

  if (productCount === 0) {
    const seedProducts = [
      // -- Apps --
      {
        title: 'Notion',
        description: 'All-in-one workspace for notes, docs, wikis, and project management. The ultimate productivity command center.',
        image_url: 'https://upload.wikimedia.org/wikipedia/commons/4/45/Notion_app_logo.png',
        link: 'https://www.notion.so/',
        category: 'app',
        badge: "Editor's Pick",
        rating: 4.8,
        price: 'Free / $10/mo',
        why_we_love: 'Replaces 5+ tools with one beautiful workspace',
        cta_text: 'Try Free ->',
        is_featured: 1
      },
      {
        title: 'Obsidian',
        description: 'A powerful knowledge base that works on local Markdown files. Build your second brain with bidirectional linking.',
        image_url: 'https://obsidian.md/images/obsidian-logo-gradient.svg',
        link: 'https://obsidian.md/',
        category: 'app',
        badge: 'Most Popular',
        rating: 4.9,
        price: 'Free',
        why_we_love: 'Your notes, your data - forever local and private',
        cta_text: 'Download Free ->'
      },
      {
        title: 'Todoist',
        description: 'The to-do list trusted by 30M+ people. Organize work and life with smart scheduling and natural language input.',
        image_url: 'https://upload.wikimedia.org/wikipedia/commons/2/2b/Todoist_logo.png',
        link: 'https://todoist.com/',
        category: 'app',
        rating: 4.7,
        price: 'Free / $5/mo',
        why_we_love: 'Natural language input makes adding tasks a breeze',
        cta_text: 'Start Free ->'
      },
      // -- Tools --
      {
        title: 'Focus Bear',
        description: 'Block distractions and build habits with science-backed focus sessions. Designed for ADHD-friendly productivity.',
        image_url: 'https://www.focusbear.io/wp-content/uploads/2023/06/cropped-Focus-Bear-Logo-1.png',
        link: 'https://www.focusbear.io/',
        category: 'tool',
        rating: 4.5,
        price: '$5/mo',
        why_we_love: 'ADHD-friendly design actually works for everyone',
        cta_text: 'Try It ->'
      },
      {
        title: 'Toggl Track',
        description: 'Simple and intuitive time tracking for teams and freelancers. Understand where your time really goes.',
        image_url: 'https://toggl.com/blog/wp-content/uploads/2024/02/toggl-track-icon.png',
        link: 'https://toggl.com/track/',
        category: 'tool',
        rating: 4.6,
        price: 'Free / $9/mo',
        why_we_love: 'One-click tracking reveals your real time habits',
        cta_text: 'Track Free ->'
      },
      {
        title: 'RescueTime',
        description: 'Automatic time-tracking that gives you a true picture of your digital life. Block distractions and set goals.',
        image_url: 'https://www.rescuetime.com/assets/favicon/apple-touch-icon.png',
        link: 'https://www.rescuetime.com/',
        category: 'tool',
        badge: 'Staff Pick',
        rating: 4.4,
        price: 'Free / $12/mo',
        why_we_love: 'Runs silently in background - zero effort time insights',
        cta_text: 'Get Started ->'
      },
      // -- Wellness --
      {
        title: 'Headspace',
        description: 'Meditation and mindfulness made simple. Reduce stress and improve focus with guided sessions and sleep sounds.',
        image_url: 'https://upload.wikimedia.org/wikipedia/commons/4/4a/Headspace_logo.svg',
        link: 'https://www.headspace.com/',
        category: 'wellness',
        rating: 4.8,
        price: '$13/mo',
        why_we_love: 'Even 5 minutes daily transforms your focus quality',
        cta_text: 'Start Free Trial ->'
      },
      {
        title: 'Calm',
        description: 'Sleep better, reduce stress, and live mindfully. Features sleep stories narrated by celebrities and masterclasses.',
        image_url: 'https://www.calm.com/favicon.ico',
        link: 'https://www.calm.com/',
        category: 'wellness',
        rating: 4.7,
        price: '$15/mo',
        why_we_love: 'Sleep stories are game-changing for rest quality',
        cta_text: 'Try Calm ->'
      },
      // -- Hardware / Gear --
      {
        title: 'Logitech MX Keys',
        description: 'Premium wireless keyboard with smart backlighting, multi-device flow, and perfect stroke keys for all-day comfort.',
        image_url: 'https://resource.logitechg.com/w_386,ar_1.0,c_limit,f_auto,q_auto,dpr_2.0/d_transparent.gif/content/dam/gaming/en/non-702702702702702702702702702702702702/mx-keys-702702702702702702702702702702702702702702702.png',
        link: 'https://www.logitech.com/en-us/products/keyboards/mx-keys-s.html',
        category: 'hardware',
        badge: 'Top Rated',
        rating: 4.8,
        price: '$109',
        why_we_love: "The backlit keys and multi-device switching are chef's kiss",
        cta_text: 'Check Price ->'
      },
      {
        title: 'Sony WH-1000XM5',
        description: 'Industry-leading noise cancellation headphones. 30-hour battery, speak-to-chat, and multipoint connection.',
        image_url: 'https://www.sony.com/image/5d02da5d-ced8-4e48-b1c9-8d0f85ee70c8',
        link: 'https://www.sony.com/en/headphones/wh-1000xm5/',
        category: 'hardware',
        rating: 4.9,
        price: '$348',
        why_we_love: 'Total silence on demand - the ultimate focus accessory',
        cta_text: 'Check Price ->'
      },
      // -- Books --
      {
        title: 'Atomic Habits',
        description: "James Clear's groundbreaking guide to building good habits and breaking bad ones. Tiny changes, remarkable results.",
        image_url: 'https://images-na.ssl-images-amazon.com/images/I/81bGKUa1e0L.jpg',
        link: 'https://www.amazon.com/Atomic-Habits-Proven-Build-Break/dp/0735211299',
        category: 'books',
        badge: '#1 Bestseller',
        rating: 4.9,
        price: '$11.98',
        why_we_love: 'The 1% improvement principle that changed millions of lives',
        cta_text: 'Get on Amazon ->',
        is_featured: 0
      },
      {
        title: 'Deep Work',
        description: "Cal Newport's rules for focused success. Learn to focus without distraction on a cognitively demanding task.",
        image_url: 'https://images-na.ssl-images-amazon.com/images/I/51vmivI5KvL.jpg',
        link: 'https://www.amazon.com/Deep-Work-Focused-Success-Distracted/dp/1455586692',
        category: 'books',
        rating: 4.7,
        price: '$12.49',
        why_we_love: "Pairs perfectly with DailyPulse's Pomodoro timer",
        cta_text: 'Get on Amazon ->'
      },
      {
        title: 'The 5 AM Club',
        description: "Robin Sharma's life-changing morning routine. Own your morning, elevate your life with the 20/20/20 formula.",
        image_url: 'https://images-na.ssl-images-amazon.com/images/I/71sBF+MAOAL.jpg',
        link: 'https://www.amazon.com/AM-Club-Morning-Elevate-Life/dp/1443456624',
        category: 'books',
        rating: 4.5,
        price: '$14.99',
        why_we_love: "Use with DailyPulse's alarms for the ultimate morning routine",
        cta_text: 'Get on Amazon ->'
      },
      // -- Courses --
      {
        title: 'Learning How to Learn',
        description: "The world's most popular online course by Dr. Barbara Oakley. Master the most effective learning techniques used by experts.",
        image_url: 'https://d3njjcbhbojbd.cloudfront.net/api/utilities/v1/imageproxy/https://coursera-course-photos.s3.amazonaws.com/08/33f720502a11e59e72391aa537f5c9/Learning-How-to-Learn-Logo-with-title.png',
        link: 'https://www.coursera.org/learn/learning-how-to-learn',
        category: 'courses',
        badge: 'Free Course',
        rating: 4.8,
        price: 'Free',
        why_we_love: '4M+ students - pairs brilliantly with Study Hub timers',
        cta_text: 'Enroll Free ->'
      },
      {
        title: 'The Science of Well-Being',
        description: "Yale's most popular course on happiness, now free on Coursera. Learn what psychology says about living a fulfilling life.",
        image_url: 'https://d3njjcbhbojbd.cloudfront.net/api/utilities/v1/imageproxy/https://coursera-course-photos.s3.amazonaws.com/7f/cf5430cfac11e8bd0c3335b4490c1f/wellbeing.png',
        link: 'https://www.coursera.org/learn/the-science-of-well-being',
        category: 'courses',
        rating: 4.9,
        price: 'Free',
        why_we_love: 'Science-backed habits for genuine happiness and health',
        cta_text: 'Enroll Free ->'
      }
    ];

    const insertStmt = db.prepare(
      `INSERT INTO affiliate_products 
       (title, description, image_url, link, category, badge, rating, price, why_we_love, cta_text, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const p of seedProducts) {
      insertStmt.run([
        p.title, p.description, p.image_url, p.link, p.category,
        p.badge || null, p.rating || null, p.price || null,
        p.why_we_love || null, p.cta_text || 'View Product',
        p.is_featured || 0
      ]);
    }
    insertStmt.free();

    persistDB();
    console.log(`Seeded ${seedProducts.length} affiliate products into database`);
  }

  // ---------------------------------------------------
  // -- API ROUTES --
  // ---------------------------------------------------

  /**
   * GET /api/resources
   * Returns all affiliate products sorted by click_count (most popular first)
   */
  app.get('/api/resources', (req, res) => {
    try {
      const result = db.exec(
        `SELECT id, title, description, image_url, link, click_count, category,
                badge, rating, price, why_we_love, cta_text, is_featured
         FROM affiliate_products ORDER BY click_count DESC`
      );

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
   * GET /api/resources/featured
   * Returns one featured product for the dashboard widget
   */
  app.get('/api/resources/featured', (req, res) => {
    try {
      const result = db.exec(
        `SELECT id, title, description, image_url, link, click_count, category,
                badge, rating, price, why_we_love, cta_text
         FROM affiliate_products
         WHERE is_featured = 1
         ORDER BY RANDOM()
         LIMIT 1`
      );

      let product = null;
      if (result.length > 0) {
        const columns = result[0].columns;
        const row = result[0].values[0];
        product = {};
        columns.forEach((col, i) => { product[col] = row[i]; });
      }

      res.json({ success: true, data: product });
    } catch (err) {
      console.error('Error fetching featured product:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch featured product' });
    }
  });

  /**
   * POST /api/track-click
   * Logs a click event and increments product click_count if applicable
   * Body: { type: "affiliate" | "tipjar", targetId: "...", tier: "coffee" | "pizza" | "rocket" }
   */
  app.post('/api/track-click', (req, res) => {
    try {
      const { type, targetId, tier } = req.body;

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

      // If tipjar, also log to tip_clicks table
      if (type === 'tipjar') {
        db.run(
          'INSERT INTO tip_clicks (tier) VALUES (?)',
          [tier || 'coffee']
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

  /**
   * GET /api/stats/supporters
   * Returns total tip jar click count for social proof
   */
  app.get('/api/stats/supporters', (req, res) => {
    try {
      const result = db.exec('SELECT COUNT(*) as total FROM tip_clicks');
      const total = result[0]?.values[0]?.[0] || 0;

      const tierResult = db.exec(
        `SELECT tier, COUNT(*) as count FROM tip_clicks GROUP BY tier`
      );

      const tiers = {};
      if (tierResult.length > 0) {
        for (const row of tierResult[0].values) {
          tiers[row[0]] = row[1];
        }
      }

      res.json({ success: true, data: { total, tiers } });
    } catch (err) {
      console.error('Error fetching supporter stats:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch stats' });
    }
  });

  // -- Catch-all: serve index.html for any non-API route --
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
  });

  // -- Start Server --
  app.listen(PORT, () => {
    console.log(`
  -----------------------------------------------
     DailyPulse Server Running               
     -> http://localhost:${PORT}                    
     -> API: http://localhost:${PORT}/api/resources 
  -----------------------------------------------
    `);
  });
}

// -- Boot --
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
  console.log('\\n Database saved & closed. Server shut down gracefully.');
  process.exit(0);
});
