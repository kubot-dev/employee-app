document.addEventListener('DOMContentLoaded', () => {
    const logoutBtn = document.getElementById('logoutBtn');
    const usernameSpan = document.getElementById('username');
    const adminSection = document.getElementById('adminSection');
    const newsList = document.getElementById('newsList');
    const createNewsForm = document.getElementById('createNewsForm');
    const createUserForm = document.getElementById('createUserForm');
    const createGroupForm = document.getElementById('createGroupForm');
    const editUserForm = document.getElementById('editUserForm');
    const editUserModal = document.getElementById('editUserModal');
    const editNewsForm = document.getElementById('editNewsForm');
    const editNewsModal = document.getElementById('editNewsModal');
    const readersModal = document.getElementById('readersModal');
    const closeUserModal = document.getElementById('closeUserModal');
    const closeNewsModal = document.getElementById('closeNewsModal');
    const closeReadersModal = document.getElementById('closeReadersModal');
    const tabButtons = document.querySelectorAll('.tab-button');

    let isAdmin = false;
    let allGroups = [];
    let currentSessionUserId = null;

    // Check authentication
    fetch('/api/auth/check')
        .then(response => response.json())
        .then(data => {
            if (!data.authenticated) {
                window.location.href = '/';
            } else {
                usernameSpan.textContent = data.username;
                isAdmin = data.isAdmin;

                if (isAdmin) {
                    adminSection.style.display = 'block';
                    loadGroups();
                }

                loadNews();
            }
        })
        .catch(() => {
            window.location.href = '/';
        });

    // Tab switching
    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            const tabName = button.getAttribute('data-tab');

            tabButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');

            document.querySelectorAll('.tab-content').forEach(content => {
                content.classList.remove('active');
            });
            document.getElementById(tabName).classList.add('active');

            // Reload groups when switching to Manage Groups tab
            if (tabName === 'manageGroups') {
                loadGroups();
            }

            // Reload users when switching to Manage Users tab
            if (tabName === 'manageUsers') {
                loadUsers();
            }
        });
    });

    // Modal close handlers
    closeUserModal.addEventListener('click', () => {
        editUserModal.style.display = 'none';
    });

    closeNewsModal.addEventListener('click', () => {
        editNewsModal.style.display = 'none';
    });

    closeReadersModal.addEventListener('click', () => {
        readersModal.style.display = 'none';
    });

    window.addEventListener('click', (event) => {
        if (event.target === editUserModal) {
            editUserModal.style.display = 'none';
        }
        if (event.target === editNewsModal) {
            editNewsModal.style.display = 'none';
        }
        if (event.target === readersModal) {
            readersModal.style.display = 'none';
        }
    });

    // Logout
    logoutBtn.addEventListener('click', async () => {
        try {
            await fetch('/api/logout', { method: 'POST' });
            window.location.href = '/';
        } catch (error) {
            console.error('Logout error:', error);
        }
    });

    // Load groups
    async function loadGroups() {
        try {
            const response = await fetch('/api/groups');
            const groups = await response.json();
            allGroups = groups;

            // Update groups list in Create News tab
            const newsGroupsList = document.getElementById('newsGroupsList');
            newsGroupsList.innerHTML = groups.length === 0
                ? '<p style="color: #999; font-size: 14px;">No groups available. Create a group first.</p>'
                : groups.map(group => `
                    <div class="group-checkbox">
                        <input type="checkbox" id="news-group-${group.id}" value="${group.id}">
                        <label for="news-group-${group.id}">${escapeHtml(group.name)}</label>
                    </div>
                `).join('');

            // Update groups list in Create User tab
            const userGroupsList = document.getElementById('userGroupsList');
            userGroupsList.innerHTML = groups.length === 0
                ? '<p style="color: #999; font-size: 14px;">No groups available. Create a group first.</p>'
                : groups.map(group => `
                    <div class="group-checkbox">
                        <input type="checkbox" id="user-group-${group.id}" value="${group.id}">
                        <label for="user-group-${group.id}">${escapeHtml(group.name)}</label>
                    </div>
                `).join('');

            // Update existing groups list in Manage Groups tab
            const existingGroupsList = document.getElementById('existingGroupsList');
            existingGroupsList.innerHTML = groups.length === 0
                ? '<p style="color: #999; font-size: 14px;">No groups created yet.</p>'
                : groups.map(group => `
                    <div class="group-item">
                        <strong>${escapeHtml(group.name)}</strong>
                        <span style="color: #999; font-size: 12px; margin-left: 10px;">
                            Created ${formatDate(group.created_at)}
                        </span>
                    </div>
                `).join('');
        } catch (error) {
            console.error('Load groups error:', error);
        }
    }

    // Load news
    async function loadNews() {
        try {
            const response = await fetch('/api/news');
            const news = await response.json();

            if (news.length === 0) {
                newsList.innerHTML = '<div class="news-item"><p>No news available yet.</p></div>';
                return;
            }

            newsList.innerHTML = news.map(item => {
                const words = item.content.trim().split(/\s+/);
                const firstFourWords = words.slice(0, 4).join(' ');
                const remaining = words.slice(4).join(' ');
                const hasMore = words.length > 4;

                // Determine read badge class for admins
                let badgeClass = 'low';
                if (item.read_stats) {
                    if (item.read_stats.read_percentage >= 80) badgeClass = 'high';
                    else if (item.read_stats.read_percentage >= 50) badgeClass = 'medium';
                }

                return `
                    <div class="news-item ${!item.is_read ? 'unread' : ''}" id="news-${item.id}">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
                            <div style="flex: 1;">
                                <h3 style="margin: 0; display: inline;">${escapeHtml(item.title)}</h3>
                                ${isAdmin && item.read_stats ? `
                                    <span class="read-stats" onclick="viewReaders(${item.id})">
                                        <span class="read-badge ${badgeClass}">
                                            👁 ${item.read_stats.read_count}/${item.read_stats.total_users} (${item.read_stats.read_percentage}%)
                                        </span>
                                    </span>
                                ` : ''}
                            </div>
                            ${isAdmin ? `
                                <div style="display: flex; gap: 10px;">
                                    <button class="btn-edit" onclick="editNews(${item.id})">Edit</button>
                                    <button class="btn-delete" onclick="deleteNews(${item.id}, '${escapeHtml(item.title).replace(/'/g, "\\'")}')">Delete</button>
                                </div>
                            ` : ''}
                        </div>
                        <div class="news-meta">
                            Posted by ${escapeHtml(item.author)} on ${formatDate(item.created_at)}
                        </div>
                        <div class="news-content collapsed" id="content-${item.id}">
                            <span class="preview">${escapeHtml(firstFourWords)}</span>
                            ${hasMore ? `
                                <span class="full-content"> ${escapeHtml(remaining)}</span>
                                <button class="see-more-btn" onclick="expandNews(${item.id})">See more...</button>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');
        } catch (error) {
            console.error('Load news error:', error);
            newsList.innerHTML = '<div class="news-item"><p>Error loading news.</p></div>';
        }
    }

    // Expand news and mark as read
    window.expandNews = async function(newsId) {
        const contentDiv = document.getElementById(`content-${newsId}`);
        const newsItem = document.getElementById(`news-${newsId}`);

        if (contentDiv) {
            contentDiv.classList.remove('collapsed');
            const btn = contentDiv.querySelector('.see-more-btn');
            if (btn) btn.remove();

            // Mark as read
            try {
                await fetch(`/api/news/${newsId}/mark-read`, {
                    method: 'POST'
                });

                // Remove unread styling
                newsItem.classList.remove('unread');
            } catch (error) {
                console.error('Mark as read error:', error);
            }
        }
    };

    // View readers list (admin only)
    window.viewReaders = async function(newsId) {
        try {
            const response = await fetch(`/api/news/${newsId}/readers`);
            const data = await response.json();

            // Update stats
            document.getElementById('readersStats').innerHTML = `
                <div style="font-size: 16px; color: #333;">
                    <strong>Total Users:</strong> ${data.total_users}<br>
                    <strong>Read:</strong> ${data.read_count} (${data.read_percentage}%)<br>
                    <strong>Unread:</strong> ${data.unread_count}
                </div>
            `;

            // Update read users list
            if (data.read_users.length === 0) {
                document.getElementById('readUsersList').innerHTML = '<p style="color: #999;">No one has read this yet.</p>';
            } else {
                document.getElementById('readUsersList').innerHTML = data.read_users.map(user => `
                    <div style="padding: 8px; background: #f8f9fa; margin-bottom: 5px; border-radius: 3px;">
                        <strong>${escapeHtml(user.username)}</strong>
                        ${user.is_admin ? '<span style="color: #667eea; font-size: 12px;">(Admin)</span>' : ''}
                        <br>
                        <span style="color: #999; font-size: 12px;">Read on ${formatDate(user.read_at)}</span>
                    </div>
                `).join('');
            }

            // Update unread users list
            if (data.unread_users.length === 0) {
                document.getElementById('unreadUsersList').innerHTML = '<p style="color: #999;">Everyone has read this!</p>';
            } else {
                document.getElementById('unreadUsersList').innerHTML = data.unread_users.map(user => `
                    <div style="padding: 8px; background: #f8f9fa; margin-bottom: 5px; border-radius: 3px;">
                        <strong>${escapeHtml(user.username)}</strong>
                        ${user.is_admin ? '<span style="color: #667eea; font-size: 12px;">(Admin)</span>' : ''}
                    </div>
                `).join('');
            }

            readersModal.style.display = 'block';
        } catch (error) {
            console.error('View readers error:', error);
            alert('Error loading readers data');
        }
    };

    // Create group
    createGroupForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const groupSuccessMessage = document.getElementById('groupSuccessMessage');
        const groupErrorMessage = document.getElementById('groupErrorMessage');
        const groupName = document.getElementById('groupName').value;

        groupSuccessMessage.style.display = 'none';
        groupErrorMessage.style.display = 'none';

        try {
            const response = await fetch('/api/groups', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ name: groupName }),
            });

            const data = await response.json();

            if (response.ok) {
                groupSuccessMessage.textContent = `Group "${groupName}" created successfully!`;
                groupSuccessMessage.style.display = 'block';
                createGroupForm.reset();
                loadGroups();

                setTimeout(() => {
                    groupSuccessMessage.style.display = 'none';
                }, 3000);
            } else {
                groupErrorMessage.textContent = data.error || 'Failed to create group';
                groupErrorMessage.style.display = 'block';
            }
        } catch (error) {
            groupErrorMessage.textContent = 'Connection error. Please try again.';
            groupErrorMessage.style.display = 'block';
        }
    });

    // Create news
    createNewsForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const newsSuccessMessage = document.getElementById('newsSuccessMessage');
        const newsErrorMessage = document.getElementById('newsErrorMessage');
        const title = document.getElementById('newsTitle').value;
        const content = document.getElementById('newsContent').value;

        // Get selected groups
        const selectedGroups = Array.from(document.querySelectorAll('#newsGroupsList input[type="checkbox"]:checked'))
            .map(checkbox => parseInt(checkbox.value));

        newsSuccessMessage.style.display = 'none';
        newsErrorMessage.style.display = 'none';

        try {
            const response = await fetch('/api/news', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ title, content, groups: selectedGroups }),
            });

            const data = await response.json();

            if (response.ok) {
                newsSuccessMessage.textContent = 'News published successfully!';
                newsSuccessMessage.style.display = 'block';
                createNewsForm.reset();
                loadNews();

                setTimeout(() => {
                    newsSuccessMessage.style.display = 'none';
                }, 3000);
            } else {
                newsErrorMessage.textContent = data.error || 'Failed to publish news';
                newsErrorMessage.style.display = 'block';
            }
        } catch (error) {
            newsErrorMessage.textContent = 'Connection error. Please try again.';
            newsErrorMessage.style.display = 'block';
        }
    });

    // Create user
    createUserForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const userSuccessMessage = document.getElementById('userSuccessMessage');
        const userErrorMessage = document.getElementById('userErrorMessage');
        const username = document.getElementById('newUsername').value;
        const password = document.getElementById('newPassword').value;
        const isAdminCheckbox = document.getElementById('isAdmin').checked;

        // Get selected groups
        const selectedGroups = Array.from(document.querySelectorAll('#userGroupsList input[type="checkbox"]:checked'))
            .map(checkbox => parseInt(checkbox.value));

        userSuccessMessage.style.display = 'none';
        userErrorMessage.style.display = 'none';

        try {
            const response = await fetch('/api/users', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    username,
                    password,
                    isAdmin: isAdminCheckbox,
                    groups: selectedGroups
                }),
            });

            const data = await response.json();

            if (response.ok) {
                userSuccessMessage.textContent = `User "${username}" created successfully!`;
                userSuccessMessage.style.display = 'block';
                createUserForm.reset();

                setTimeout(() => {
                    userSuccessMessage.style.display = 'none';
                }, 3000);
            } else {
                userErrorMessage.textContent = data.error || 'Failed to create user';
                userErrorMessage.style.display = 'block';
            }
        } catch (error) {
            userErrorMessage.textContent = 'Connection error. Please try again.';
            userErrorMessage.style.display = 'block';
        }
    });

    // Load users
    async function loadUsers() {
        const usersList = document.getElementById('usersList');
        const userManagementSuccessMessage = document.getElementById('userManagementSuccessMessage');
        const userManagementErrorMessage = document.getElementById('userManagementErrorMessage');

        userManagementSuccessMessage.style.display = 'none';
        userManagementErrorMessage.style.display = 'none';

        try {
            const response = await fetch('/api/users');
            const users = await response.json();

            if (users.length === 0) {
                usersList.innerHTML = '<p style="color: #999; font-size: 14px;">No users found.</p>';
                return;
            }

            usersList.innerHTML = users.map(user => `
                <div class="user-item">
                    <div class="user-item-info">
                        <h4>
                            ${escapeHtml(user.username)}
                            ${user.is_admin ? '<span style="color: #667eea; font-size: 12px;">(Admin)</span>' : ''}
                        </h4>
                        <div class="user-meta">
                            Created ${formatDate(user.created_at)}
                        </div>
                        <div class="user-groups">
                            ${user.groups.length === 0
                                ? '<span style="color: #999; font-size: 12px;">No groups</span>'
                                : user.groups.map(g => `<span class="group-badge">${escapeHtml(g.name)}</span>`).join('')
                            }
                        </div>
                    </div>
                    <div class="user-item-actions">
                        <button class="btn-edit" onclick="editUser(${user.id})">Edit</button>
                        <button class="btn-delete" onclick="deleteUser(${user.id}, '${escapeHtml(user.username)}')">Delete</button>
                    </div>
                </div>
            `).join('');
        } catch (error) {
            console.error('Load users error:', error);
            usersList.innerHTML = '<p style="color: #dc3545;">Error loading users.</p>';
        }
    }

    // Edit user - make it global so it can be called from HTML
    window.editUser = async function(userId) {
        try {
            // Get user data
            const response = await fetch('/api/users');
            const users = await response.json();
            const user = users.find(u => u.id === userId);

            if (!user) {
                alert('User not found');
                return;
            }

            // Populate form
            document.getElementById('editUserId').value = user.id;
            document.getElementById('editUsername').value = user.username;
            document.getElementById('editPassword').value = '';
            document.getElementById('editIsAdmin').checked = user.is_admin;

            // Load groups checkboxes
            const editUserGroupsList = document.getElementById('editUserGroupsList');
            editUserGroupsList.innerHTML = allGroups.length === 0
                ? '<p style="color: #999; font-size: 14px;">No groups available.</p>'
                : allGroups.map(group => {
                    const isChecked = user.groups.some(ug => ug.id === group.id);
                    return `
                        <div class="group-checkbox">
                            <input type="checkbox" id="edit-user-group-${group.id}" value="${group.id}" ${isChecked ? 'checked' : ''}>
                            <label for="edit-user-group-${group.id}">${escapeHtml(group.name)}</label>
                        </div>
                    `;
                }).join('');

            // Clear messages
            document.getElementById('editUserSuccessMessage').style.display = 'none';
            document.getElementById('editUserErrorMessage').style.display = 'none';

            // Show modal
            editUserModal.style.display = 'block';
        } catch (error) {
            console.error('Edit user error:', error);
            alert('Error loading user data');
        }
    };

    // Delete user - make it global so it can be called from HTML
    window.deleteUser = async function(userId, username) {
        if (!confirm(`Are you sure you want to delete user "${username}"?`)) {
            return;
        }

        const userManagementSuccessMessage = document.getElementById('userManagementSuccessMessage');
        const userManagementErrorMessage = document.getElementById('userManagementErrorMessage');

        userManagementSuccessMessage.style.display = 'none';
        userManagementErrorMessage.style.display = 'none';

        try {
            const response = await fetch(`/api/users/${userId}`, {
                method: 'DELETE'
            });

            const data = await response.json();

            if (response.ok) {
                userManagementSuccessMessage.textContent = `User "${username}" deleted successfully!`;
                userManagementSuccessMessage.style.display = 'block';
                loadUsers();

                setTimeout(() => {
                    userManagementSuccessMessage.style.display = 'none';
                }, 3000);
            } else {
                userManagementErrorMessage.textContent = data.error || 'Failed to delete user';
                userManagementErrorMessage.style.display = 'block';
            }
        } catch (error) {
            userManagementErrorMessage.textContent = 'Connection error. Please try again.';
            userManagementErrorMessage.style.display = 'block';
        }
    };

    // Edit user form submission
    editUserForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const editUserSuccessMessage = document.getElementById('editUserSuccessMessage');
        const editUserErrorMessage = document.getElementById('editUserErrorMessage');
        const userId = document.getElementById('editUserId').value;
        const username = document.getElementById('editUsername').value;
        const password = document.getElementById('editPassword').value;
        const isAdminCheckbox = document.getElementById('editIsAdmin').checked;

        // Get selected groups
        const selectedGroups = Array.from(document.querySelectorAll('#editUserGroupsList input[type="checkbox"]:checked'))
            .map(checkbox => parseInt(checkbox.value));

        editUserSuccessMessage.style.display = 'none';
        editUserErrorMessage.style.display = 'none';

        try {
            const response = await fetch(`/api/users/${userId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    username,
                    password,
                    isAdmin: isAdminCheckbox,
                    groups: selectedGroups
                }),
            });

            const data = await response.json();

            if (response.ok) {
                editUserSuccessMessage.textContent = 'User updated successfully!';
                editUserSuccessMessage.style.display = 'block';

                setTimeout(() => {
                    editUserModal.style.display = 'none';
                    loadUsers();
                }, 1500);
            } else {
                editUserErrorMessage.textContent = data.error || 'Failed to update user';
                editUserErrorMessage.style.display = 'block';
            }
        } catch (error) {
            editUserErrorMessage.textContent = 'Connection error. Please try again.';
            editUserErrorMessage.style.display = 'block';
        }
    });

    // Edit news - make it global so it can be called from HTML
    window.editNews = async function(newsId) {
        try {
            // Get news data
            const response = await fetch(`/api/news/${newsId}`);
            const news = await response.json();

            if (!news || news.error) {
                alert('News not found');
                return;
            }

            // Populate form
            document.getElementById('editNewsId').value = news.id;
            document.getElementById('editNewsTitle').value = news.title;
            document.getElementById('editNewsContent').value = news.content;

            // Load groups checkboxes
            const editNewsGroupsList = document.getElementById('editNewsGroupsList');
            editNewsGroupsList.innerHTML = allGroups.length === 0
                ? '<p style="color: #999; font-size: 14px;">No groups available.</p>'
                : allGroups.map(group => {
                    const isChecked = news.groups.some(ng => ng.id === group.id);
                    return `
                        <div class="group-checkbox">
                            <input type="checkbox" id="edit-news-group-${group.id}" value="${group.id}" ${isChecked ? 'checked' : ''}>
                            <label for="edit-news-group-${group.id}">${escapeHtml(group.name)}</label>
                        </div>
                    `;
                }).join('');

            // Clear messages
            document.getElementById('editNewsSuccessMessage').style.display = 'none';
            document.getElementById('editNewsErrorMessage').style.display = 'none';

            // Show modal
            editNewsModal.style.display = 'block';
        } catch (error) {
            console.error('Edit news error:', error);
            alert('Error loading news data');
        }
    };

    // Delete news - make it global so it can be called from HTML
    window.deleteNews = async function(newsId, title) {
        if (!confirm(`Are you sure you want to delete the news post "${title}"?`)) {
            return;
        }

        try {
            const response = await fetch(`/api/news/${newsId}`, {
                method: 'DELETE'
            });

            const data = await response.json();

            if (response.ok) {
                loadNews();
            } else {
                alert(data.error || 'Failed to delete news');
            }
        } catch (error) {
            alert('Connection error. Please try again.');
        }
    };

    // Edit news form submission
    editNewsForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const editNewsSuccessMessage = document.getElementById('editNewsSuccessMessage');
        const editNewsErrorMessage = document.getElementById('editNewsErrorMessage');
        const newsId = document.getElementById('editNewsId').value;
        const title = document.getElementById('editNewsTitle').value;
        const content = document.getElementById('editNewsContent').value;

        // Get selected groups
        const selectedGroups = Array.from(document.querySelectorAll('#editNewsGroupsList input[type="checkbox"]:checked'))
            .map(checkbox => parseInt(checkbox.value));

        editNewsSuccessMessage.style.display = 'none';
        editNewsErrorMessage.style.display = 'none';

        try {
            const response = await fetch(`/api/news/${newsId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    title,
                    content,
                    groups: selectedGroups
                }),
            });

            const data = await response.json();

            if (response.ok) {
                editNewsSuccessMessage.textContent = 'News updated successfully!';
                editNewsSuccessMessage.style.display = 'block';

                setTimeout(() => {
                    editNewsModal.style.display = 'none';
                    loadNews();
                }, 1500);
            } else {
                editNewsErrorMessage.textContent = data.error || 'Failed to update news';
                editNewsErrorMessage.style.display = 'block';
            }
        } catch (error) {
            editNewsErrorMessage.textContent = 'Connection error. Please try again.';
            editNewsErrorMessage.style.display = 'block';
        }
    });

    // Helper functions
    function formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
});
