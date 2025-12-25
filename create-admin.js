const bcrypt = require('bcrypt');
const { Pool } = require('pg');

const pool = new Pool({
    user: 'tomas',
    host: 'localhost',
    database: 'employee_news',
    port: 5432,
});

async function createAdmin() {
    const username = 'admin';
    const password = 'admin123'; // Change this to a secure password

    try {
        // Check if admin already exists
        const existingUser = await pool.query(
            'SELECT * FROM users WHERE username = $1',
            [username]
        );

        if (existingUser.rows.length > 0) {
            console.log('Admin user already exists!');
            process.exit(0);
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create admin user
        await pool.query(
            'INSERT INTO users (username, password, is_admin) VALUES ($1, $2, $3)',
            [username, hashedPassword, true]
        );

        console.log('Admin user created successfully!');
        console.log('Username: admin');
        console.log('Password: admin123');
        console.log('\nPlease change the password after first login!');

        process.exit(0);
    } catch (error) {
        console.error('Error creating admin user:', error);
        process.exit(1);
    }
}

createAdmin();
