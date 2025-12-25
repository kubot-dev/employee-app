const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const { Pool } = require('pg');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// PostgreSQL connection
// Railway provides DATABASE_URL, fallback to local config for development
const pool = new Pool(
    process.env.DATABASE_URL
        ? {
            connectionString: process.env.DATABASE_URL,
            ssl: {
                rejectUnauthorized: false
            }
        }
        : {
            user: 'tomas',
            host: 'localhost',
            database: 'employee_news',
            port: 5432,
        }
);

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'your-secret-key-change-this-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production', // HTTPS in production
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Authentication middleware
const requireAuth = (req, res, next) => {
    if (req.session.userId) {
        next();
    } else {
        res.status(401).json({ error: 'Unauthorized' });
    }
};

// Admin middleware
const requireAdmin = (req, res, next) => {
    if (req.session.userId && req.session.isAdmin) {
        next();
    } else {
        res.status(403).json({ error: 'Forbidden - Admin access required' });
    }
};

// API Routes

// Login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const result = await pool.query(
            'SELECT * FROM users WHERE username = $1',
            [username]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const user = result.rows[0];
        const validPassword = await bcrypt.compare(password, user.password);

        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        req.session.userId = user.id;
        req.session.username = user.username;
        req.session.isAdmin = user.is_admin;

        res.json({
            success: true,
            isAdmin: user.is_admin,
            username: user.username
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Logout
app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Check authentication status
app.get('/api/auth/check', (req, res) => {
    if (req.session.userId) {
        res.json({
            authenticated: true,
            isAdmin: req.session.isAdmin,
            username: req.session.username
        });
    } else {
        res.json({ authenticated: false });
    }
});

// Get all news (requires authentication, filtered by user's groups)
app.get('/api/news', requireAuth, async (req, res) => {
    try {
        let result;

        // Admins see all news
        if (req.session.isAdmin) {
            result = await pool.query(
                `SELECT DISTINCT n.id, n.title, n.content, n.created_at, u.username as author,
                 EXISTS(SELECT 1 FROM news_reads nr WHERE nr.news_id = n.id AND nr.user_id = $1) as is_read
                 FROM news n
                 JOIN users u ON n.created_by = u.id
                 ORDER BY n.created_at DESC`,
                [req.session.userId]
            );
        } else {
            // Regular users see only news for their groups
            result = await pool.query(
                `SELECT DISTINCT n.id, n.title, n.content, n.created_at, u.username as author,
                 EXISTS(SELECT 1 FROM news_reads nr WHERE nr.news_id = n.id AND nr.user_id = $1) as is_read
                 FROM news n
                 JOIN users u ON n.created_by = u.id
                 JOIN news_groups ng ON n.id = ng.news_id
                 JOIN user_groups ug ON ng.group_id = ug.group_id
                 WHERE ug.user_id = $1
                 ORDER BY n.created_at DESC`,
                [req.session.userId]
            );
        }

        // For admins, add read statistics for each news
        if (req.session.isAdmin) {
            const newsWithStats = await Promise.all(
                result.rows.map(async (news) => {
                    // Get total users who should see this news (users in the news groups)
                    const totalUsersResult = await pool.query(
                        `SELECT COUNT(DISTINCT ug.user_id) as total
                         FROM user_groups ug
                         JOIN news_groups ng ON ug.group_id = ng.group_id
                         WHERE ng.news_id = $1`,
                        [news.id]
                    );

                    // Get count of users who have read this news
                    const readCountResult = await pool.query(
                        `SELECT COUNT(*) as read_count
                         FROM news_reads
                         WHERE news_id = $1`,
                        [news.id]
                    );

                    const totalUsers = parseInt(totalUsersResult.rows[0].total);
                    const readCount = parseInt(readCountResult.rows[0].read_count);

                    return {
                        ...news,
                        read_stats: {
                            read_count: readCount,
                            total_users: totalUsers,
                            read_percentage: totalUsers > 0 ? Math.round((readCount / totalUsers) * 100) : 0
                        }
                    };
                })
            );
            res.json(newsWithStats);
        } else {
            res.json(result.rows);
        }
    } catch (error) {
        console.error('Get news error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Create news (admin only)
app.post('/api/news', requireAdmin, async (req, res) => {
    const { title, content, groups } = req.body;

    if (!title || !content) {
        return res.status(400).json({ error: 'Title and content are required' });
    }

    if (!groups || groups.length === 0) {
        return res.status(400).json({ error: 'At least one group must be selected' });
    }

    try {
        // Start transaction
        await pool.query('BEGIN');

        // Insert news
        const newsResult = await pool.query(
            'INSERT INTO news (title, content, created_by) VALUES ($1, $2, $3) RETURNING *',
            [title, content, req.session.userId]
        );

        const newsId = newsResult.rows[0].id;

        // Link news to groups
        for (const groupId of groups) {
            await pool.query(
                'INSERT INTO news_groups (news_id, group_id) VALUES ($1, $2)',
                [newsId, groupId]
            );
        }

        await pool.query('COMMIT');

        res.json({ success: true, news: newsResult.rows[0] });
    } catch (error) {
        await pool.query('ROLLBACK');
        console.error('Create news error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Get single news with groups (admin only)
app.get('/api/news/:id', requireAdmin, async (req, res) => {
    const newsId = parseInt(req.params.id);

    try {
        // Get news details
        const newsResult = await pool.query(
            `SELECT n.id, n.title, n.content, n.created_at, u.username as author
             FROM news n
             JOIN users u ON n.created_by = u.id
             WHERE n.id = $1`,
            [newsId]
        );

        if (newsResult.rows.length === 0) {
            return res.status(404).json({ error: 'News not found' });
        }

        // Get groups for this news
        const groupsResult = await pool.query(
            `SELECT g.id, g.name
             FROM groups g
             JOIN news_groups ng ON g.id = ng.group_id
             WHERE ng.news_id = $1`,
            [newsId]
        );

        const news = {
            ...newsResult.rows[0],
            groups: groupsResult.rows
        };

        res.json(news);
    } catch (error) {
        console.error('Get news error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Update news (admin only)
app.put('/api/news/:id', requireAdmin, async (req, res) => {
    const newsId = parseInt(req.params.id);
    const { title, content, groups } = req.body;

    if (!title || !content) {
        return res.status(400).json({ error: 'Title and content are required' });
    }

    if (!groups || groups.length === 0) {
        return res.status(400).json({ error: 'At least one group must be selected' });
    }

    try {
        // Start transaction
        await pool.query('BEGIN');

        // Update news
        const result = await pool.query(
            'UPDATE news SET title = $1, content = $2 WHERE id = $3 RETURNING *',
            [title, content, newsId]
        );

        if (result.rows.length === 0) {
            await pool.query('ROLLBACK');
            return res.status(404).json({ error: 'News not found' });
        }

        // Delete existing news-group relationships
        await pool.query('DELETE FROM news_groups WHERE news_id = $1', [newsId]);

        // Insert new news-group relationships
        for (const groupId of groups) {
            await pool.query(
                'INSERT INTO news_groups (news_id, group_id) VALUES ($1, $2)',
                [newsId, groupId]
            );
        }

        await pool.query('COMMIT');

        res.json({ success: true, message: 'News updated successfully' });
    } catch (error) {
        await pool.query('ROLLBACK');
        console.error('Update news error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Delete news (admin only)
app.delete('/api/news/:id', requireAdmin, async (req, res) => {
    const newsId = parseInt(req.params.id);

    try {
        // Delete news (cascade will handle news_groups)
        const result = await pool.query(
            'DELETE FROM news WHERE id = $1 RETURNING title',
            [newsId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'News not found' });
        }

        res.json({ success: true, message: 'News deleted successfully' });
    } catch (error) {
        console.error('Delete news error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Mark news as read
app.post('/api/news/:id/mark-read', requireAuth, async (req, res) => {
    const newsId = parseInt(req.params.id);
    const userId = req.session.userId;

    try {
        // Insert or ignore if already exists
        await pool.query(
            'INSERT INTO news_reads (user_id, news_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [userId, newsId]
        );

        res.json({ success: true, message: 'News marked as read' });
    } catch (error) {
        console.error('Mark as read error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Get readers list for a news post (admin only)
app.get('/api/news/:id/readers', requireAdmin, async (req, res) => {
    const newsId = parseInt(req.params.id);

    try {
        // Get all users who should see this news (based on groups)
        const eligibleUsersResult = await pool.query(
            `SELECT DISTINCT u.id, u.username, u.is_admin
             FROM users u
             JOIN user_groups ug ON u.id = ug.user_id
             JOIN news_groups ng ON ug.group_id = ng.group_id
             WHERE ng.news_id = $1
             ORDER BY u.username ASC`,
            [newsId]
        );

        // Get users who have read this news
        const readersResult = await pool.query(
            `SELECT nr.user_id, nr.read_at, u.username
             FROM news_reads nr
             JOIN users u ON nr.user_id = u.id
             WHERE nr.news_id = $1`,
            [newsId]
        );

        // Create a map of readers for quick lookup
        const readersMap = {};
        readersResult.rows.forEach(reader => {
            readersMap[reader.user_id] = reader.read_at;
        });

        // Combine data
        const users = eligibleUsersResult.rows.map(user => ({
            id: user.id,
            username: user.username,
            is_admin: user.is_admin,
            has_read: !!readersMap[user.id],
            read_at: readersMap[user.id] || null
        }));

        // Separate into read and unread
        const readUsers = users.filter(u => u.has_read);
        const unreadUsers = users.filter(u => !u.has_read);

        res.json({
            total_users: users.length,
            read_count: readUsers.length,
            unread_count: unreadUsers.length,
            read_percentage: users.length > 0 ? Math.round((readUsers.length / users.length) * 100) : 0,
            read_users: readUsers,
            unread_users: unreadUsers
        });
    } catch (error) {
        console.error('Get readers error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Create user (admin only)
app.post('/api/users', requireAdmin, async (req, res) => {
    const { username, password, isAdmin, groups } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
    }

    if (!groups || groups.length === 0) {
        return res.status(400).json({ error: 'At least one group must be selected' });
    }

    try {
        // Check if username already exists
        const existingUser = await pool.query(
            'SELECT * FROM users WHERE username = $1',
            [username]
        );

        if (existingUser.rows.length > 0) {
            return res.status(400).json({ error: 'Username already exists' });
        }

        // Start transaction
        await pool.query('BEGIN');

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Insert new user
        const result = await pool.query(
            'INSERT INTO users (username, password, is_admin) VALUES ($1, $2, $3) RETURNING id, username, is_admin',
            [username, hashedPassword, isAdmin || false]
        );

        const userId = result.rows[0].id;

        // Link user to groups
        for (const groupId of groups) {
            await pool.query(
                'INSERT INTO user_groups (user_id, group_id) VALUES ($1, $2)',
                [userId, groupId]
            );
        }

        await pool.query('COMMIT');

        res.json({ success: true, user: result.rows[0] });
    } catch (error) {
        await pool.query('ROLLBACK');
        console.error('Create user error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Get all groups (admin only)
app.get('/api/groups', requireAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM groups ORDER BY name ASC'
        );

        res.json(result.rows);
    } catch (error) {
        console.error('Get groups error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Create group (admin only)
app.post('/api/groups', requireAdmin, async (req, res) => {
    const { name } = req.body;

    if (!name) {
        return res.status(400).json({ error: 'Group name is required' });
    }

    try {
        // Check if group already exists
        const existingGroup = await pool.query(
            'SELECT * FROM groups WHERE name = $1',
            [name]
        );

        if (existingGroup.rows.length > 0) {
            return res.status(400).json({ error: 'Group already exists' });
        }

        // Insert new group
        const result = await pool.query(
            'INSERT INTO groups (name) VALUES ($1) RETURNING *',
            [name]
        );

        res.json({ success: true, group: result.rows[0] });
    } catch (error) {
        console.error('Create group error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Get all users with their groups (admin only)
app.get('/api/users', requireAdmin, async (req, res) => {
    try {
        const usersResult = await pool.query(
            'SELECT id, username, is_admin, created_at FROM users ORDER BY username ASC'
        );

        // Get groups for each user
        const usersWithGroups = await Promise.all(
            usersResult.rows.map(async (user) => {
                const groupsResult = await pool.query(
                    `SELECT g.id, g.name
                     FROM groups g
                     JOIN user_groups ug ON g.id = ug.group_id
                     WHERE ug.user_id = $1
                     ORDER BY g.name ASC`,
                    [user.id]
                );
                return {
                    ...user,
                    groups: groupsResult.rows
                };
            })
        );

        res.json(usersWithGroups);
    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Update user (admin only)
app.put('/api/users/:id', requireAdmin, async (req, res) => {
    const userId = parseInt(req.params.id);
    const { username, password, isAdmin, groups } = req.body;

    if (!username) {
        return res.status(400).json({ error: 'Username is required' });
    }

    if (!groups || groups.length === 0) {
        return res.status(400).json({ error: 'At least one group must be selected' });
    }

    try {
        // Check if username already exists (excluding current user)
        const existingUser = await pool.query(
            'SELECT * FROM users WHERE username = $1 AND id != $2',
            [username, userId]
        );

        if (existingUser.rows.length > 0) {
            return res.status(400).json({ error: 'Username already exists' });
        }

        // Start transaction
        await pool.query('BEGIN');

        // Update user
        if (password && password.trim() !== '') {
            // If password provided, hash and update it
            const hashedPassword = await bcrypt.hash(password, 10);
            await pool.query(
                'UPDATE users SET username = $1, password = $2, is_admin = $3 WHERE id = $4',
                [username, hashedPassword, isAdmin || false, userId]
            );
        } else {
            // If no password, just update username and admin status
            await pool.query(
                'UPDATE users SET username = $1, is_admin = $2 WHERE id = $3',
                [username, isAdmin || false, userId]
            );
        }

        // Delete existing user-group relationships
        await pool.query('DELETE FROM user_groups WHERE user_id = $1', [userId]);

        // Insert new user-group relationships
        for (const groupId of groups) {
            await pool.query(
                'INSERT INTO user_groups (user_id, group_id) VALUES ($1, $2)',
                [userId, groupId]
            );
        }

        await pool.query('COMMIT');

        res.json({ success: true, message: 'User updated successfully' });
    } catch (error) {
        await pool.query('ROLLBACK');
        console.error('Update user error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Delete user (admin only)
app.delete('/api/users/:id', requireAdmin, async (req, res) => {
    const userId = parseInt(req.params.id);

    // Prevent admin from deleting themselves
    if (userId === req.session.userId) {
        return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    try {
        // Delete user (cascade will handle user_groups)
        const result = await pool.query(
            'DELETE FROM users WHERE id = $1 RETURNING username',
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({ success: true, message: 'User deleted successfully' });
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({ error: 'Server error' });
    }
});

// Serve HTML pages
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/news', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'news.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
