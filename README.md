# Employee News Application

A simple employee news application built with HTML, CSS, JavaScript, Node.js, Express, and PostgreSQL.

## Features

- User authentication with login/logout
- Role-based access (Admin and Regular users)
- **Group-based news distribution** - News posts are only visible to specific groups
- Admin can create and manage groups
- **News management** - Admin can create, edit, update, and delete news posts
- Assign news posts to multiple groups
- Admin can register new employee accounts and assign them to groups
- **User management** - Admin can view, edit, update, and delete users
- Update user passwords, admin status, and group memberships
- News displayed in chronological order (newest first)
- Clean and responsive interface with modal dialogs
- Edit and Delete buttons on news posts (admin only)

## Requirements

- Node.js (v14 or higher)
- PostgreSQL (v15)

## Installation & Setup

The application is already set up and running!

## Default Admin Credentials

- **Username:** `admin`
- **Password:** `admin123`

**Important:** Please create a new admin account after first login and delete this default account for security.

## How to Use

1. **Start the server** (if not already running):
   ```bash
   node server.js
   ```

2. **Access the application:**
   Open your browser and go to: `http://localhost:3000`

3. **Login:**
   - Use the admin credentials above for the first login
   - Regular employees will use credentials created by the admin

4. **Admin Functions:**
   After logging in as admin, you'll see the Admin Panel with four tabs:

   - **Manage Groups:** Create and view groups
     - Enter a group name (e.g., "IT Department", "Sales Team", "All Employees")
     - Click "Create Group"
     - View all existing groups below

   - **Create User:** Register new employee accounts
     - Enter username
     - Set password
     - Check "Admin user" if creating another admin
     - **Select one or more groups** the user should belong to
     - Click "Create User"

   - **Create News:** Publish news for employees
     - Enter a title
     - Write the content
     - **Select one or more groups** that should see this news
     - Click "Publish News"

   - **Manage Users:** View, edit, and delete users
     - View all users with their groups and roles
     - Click "Edit" to modify user details, password, admin status, and group memberships
     - Click "Delete" to remove a user (cannot delete yourself)
     - Update user groups to control which news they can see

5. **View and Manage News:**
   - **Admins** can view all news posts regardless of groups
   - **Regular users** only see news posts assigned to their groups
   - All news is displayed in chronological order (newest first)
   - **Admin controls on each news post:**
     - Click "Edit" to modify the title, content, and target groups
     - Click "Delete" to remove a news post (with confirmation)

## Project Structure

```
krstny-projekt/
├── server.js              # Express backend server
├── package.json           # Node.js dependencies
├── schema.sql             # Database schema
├── create-admin.js        # Script to create admin user
├── public/
│   ├── login.html         # Login page
│   ├── news.html          # News feed page
│   ├── css/
│   │   └── styles.css     # Application styles
│   └── js/
│       ├── login.js       # Login page logic
│       └── news.js        # News page logic
└── README.md              # This file
```

## Database Information

- **Database Name:** `employee_news`
- **Tables:**
  - `users` - Stores user credentials and roles
  - `news` - Stores news posts
  - `groups` - Stores group information
  - `user_groups` - Links users to groups (many-to-many)
  - `news_groups` - Links news posts to groups (many-to-many)

## Example Workflow

Here's a typical workflow for setting up and using the application:

1. **Login as admin** (username: `admin`, password: `admin123`)
2. **Create groups** in the "Manage Groups" tab:
   - Create "IT Department"
   - Create "Sales Team"
   - Create "Management"
   - Create "All Employees"
3. **Create users** in the "Create User" tab:
   - Create user "john" and assign to "IT Department" and "All Employees"
   - Create user "sarah" and assign to "Sales Team" and "All Employees"
   - Create user "mike" and assign to "Management" and "All Employees"
4. **Create news posts** in the "Create News" tab:
   - Post "Server Maintenance" - assign to "IT Department" only
   - Post "Company Picnic" - assign to "All Employees"
   - Post "Q4 Sales Goals" - assign to "Sales Team" and "Management"
5. **Result:**
   - John (IT) will see: Server Maintenance, Company Picnic
   - Sarah (Sales) will see: Company Picnic, Q4 Sales Goals
   - Mike (Management) will see: Company Picnic, Q4 Sales Goals
   - Admin will see: All news posts

## Security Features

- Password hashing using bcrypt
- Session-based authentication
- SQL injection protection using parameterized queries
- XSS protection through HTML escaping
- Group-based access control for news visibility

## Stopping the Server

To stop the server, press `Ctrl+C` in the terminal where it's running.

## Troubleshooting

If you encounter any issues:

1. **Database connection error:**
   - Ensure PostgreSQL is running: `brew services list`
   - Start if needed: `brew services start postgresql@15`

2. **Port already in use:**
   - The application runs on port 3000 by default
   - Change the PORT value in server.js if needed

3. **Can't login:**
   - Recreate admin user: `node create-admin.js`

## Network Access

To access the application from other devices on your local network:

1. Find your computer's local IP address:
   ```bash
   ifconfig | grep "inet " | grep -v 127.0.0.1
   ```

2. Update server.js to listen on all interfaces:
   ```javascript
   app.listen(PORT, '0.0.0.0', () => {
       console.log(`Server running on http://0.0.0.0:${PORT}`);
   });
   ```

3. Access from other devices using: `http://YOUR_LOCAL_IP:3000`
