const API_URL = 'http://localhost:3000/api';

// Utilities
function logout() {
    localStorage.clear();
    window.location.href = 'login.html';
}

function switchTab(tabId) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    // Use currentTarget to ensure we get the button even if an icon inside was clicked
    event.currentTarget.classList.add('active');
    document.getElementById(tabId + '-tab').classList.add('active');
}

function togglePassword(inputId) {
    const input = document.getElementById(inputId);
    const toggle = event.target;
    if (input.type === 'password') {
        input.type = 'text';
        toggle.innerText = '🔒';
    } else {
        input.type = 'password';
        toggle.innerText = '👁️';
    }
}

// Login Logic
const loginForm = document.getElementById('loginForm');
if(loginForm) {
    const roleSelect = document.getElementById('role');
    const usernameLabel = document.getElementById('usernameLabel');
    const usernameInput = document.getElementById('username');

    roleSelect.addEventListener('change', (e) => {
        if(e.target.value === 'admin') {
            usernameLabel.innerText = 'Admin Username';
            usernameInput.placeholder = 'Enter admin username e.g., admin';
        } else {
            usernameLabel.innerText = 'Student ID';
            usernameInput.placeholder = 'Enter your ID e.g., STU001';
        }
    });

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const role = roleSelect.value;
        const username = usernameInput.value;
        const password = document.getElementById('password').value;
        const btn = document.getElementById('loginBtn');
        const err = document.getElementById('loginError');
        
        btn.innerText = 'Authenticating...';
        btn.disabled = true;
        err.style.display = 'none';

        try {
            const res = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role, username, password })
            });
            const data = await res.json();
            
            if(data.success) {
                localStorage.setItem('role', role);
                if(role === 'student') {
                    localStorage.setItem('student_id', data.student_id);
                    localStorage.setItem('is_first_login', data.is_first_login);
                    window.location.href = 'student.html';
                } else {
                    window.location.href = 'admin.html';
                }
            } else {
                err.innerText = data.message;
                err.style.display = 'block';
            }
        } catch (error) {
            err.innerText = 'Failed to connect to server';
            err.style.display = 'block';
        } finally {
            btn.innerText = 'Sign In';
            btn.disabled = false;
        }
    });
}

// Student Dashboard Logic
let globalCurrentFeeId = null;

async function loadStudentDashboard() {
    const isFirstLogin = localStorage.getItem('is_first_login') === 'true';
    const studentId = localStorage.getItem('student_id');
    
    if (isFirstLogin) {
        document.getElementById('passwordModal').classList.add('active');
    } else {
        document.getElementById('mainDashboard').style.visibility = 'visible';
        await fetchStudentDetails(studentId);
    }

    const passForm = document.getElementById('passwordChangeForm');
    if(passForm) {
        passForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const pass = document.getElementById('newPass').value;
            const conf = document.getElementById('confirmPass').value;
            const err = document.getElementById('passError');
            const btn = document.getElementById('passBtn');

            if(pass !== conf) {
                err.innerText = "Passwords don't match!";
                err.style.display = 'block';
                return;
            }

            btn.disabled = true;
            btn.innerText = "Saving...";

            try {
                const res = await fetch(`${API_URL}/auth/change-password`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ student_id: studentId, newPassword: pass })
                });
                const data = await res.json();
                if(data.success) {
                    localStorage.setItem('is_first_login', 'false');
                    document.getElementById('passwordModal').classList.remove('active');
                    document.getElementById('mainDashboard').style.visibility = 'visible';
                    await fetchStudentDetails(studentId);
                }
            } catch (error) {
                err.innerText = 'Server error during password update';
                err.style.display = 'block';
            }
            btn.disabled = false;
            btn.innerText = "Save & Continue";
        });
    }
}

async function fetchStudentDetails(studentId) {
    try {
        const res = await fetch(`${API_URL}/students/${studentId}`);
        const { data } = await res.json();
        
        document.getElementById('studentNameHeader').innerText = data.name;
        document.getElementById('stId').innerText = data.student_id;
        document.getElementById('stCourse').innerText = data.course;
        document.getElementById('stRoom').innerText = data.room_no || 'Unassigned';
        
        if(!data.room_no) document.getElementById('stRoom').classList.add('badge-warning');

        // Fetch Fee Status
        const feeRes = await fetch(`${API_URL}/fees/student/${studentId}`);
        const feeData = await feeRes.json();
        
        if(feeData.data.length > 0) {
            const currentFee = feeData.data[0];
            document.getElementById('stFeeAmt').innerText = currentFee.amount;
            const feeEl = document.getElementById('stFeeStatus');
            feeEl.innerText = currentFee.status;
            
            if(currentFee.status === 'Paid') {
                feeEl.className = 'badge badge-success';
                document.getElementById('payAction').style.display = 'none';
            } else {
                feeEl.className = 'badge badge-danger';
                document.getElementById('payAction').style.display = 'block';
                globalCurrentFeeId = currentFee.fee_id;
            }
        }
    } catch(err) {
        console.error(err);
    }
}

async function payStudentFee() {
    if(!globalCurrentFeeId) return;
    try {
        if(!confirm("Proceed with mock payment simulation?")) return;
        
        const res = await fetch(`${API_URL}/fees/pay`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ fee_id: globalCurrentFeeId })
        });
        const data = await res.json();
        if(data.success) {
            alert('Payment Successful!');
            fetchStudentDetails(localStorage.getItem('student_id'));
        }
    } catch(err) {
        console.error(err);
    }
}

// Admin Dashboard Logic
async function loadAdminDashboard() {
    loadStudents();
    loadRooms();
    loadFees();
    loadStaff();

    const staffForm = document.getElementById('addStaffForm');
    if(staffForm) {
        staffForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const staff_id = document.getElementById('newStaffId').value;
            const name = document.getElementById('newStaffName').value;
            const role = document.getElementById('newStaffRole').value;
            const contact = document.getElementById('newStaffContact').value;

            try {
                const res = await fetch(`${API_URL}/staff`, {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({ staff_id, name, role, contact })
                });
                const data = await res.json();
                if(data.success) {
                    alert('Staff added!');
                    document.getElementById('staffModal').classList.remove('active');
                    loadStaff();
                } else {
                    alert(data.message);
                }
            } catch(err) { alert('Error adding staff'); }
        });
    }
}

function getBadgeHTML(status) {
    if(status === 'Paid') return `<span class="badge badge-success">Paid</span>`;
    if(status === 'Pending') return `<span class="badge badge-danger">Pending</span>`;
    return status;
}

// Load Students
async function loadStudents() {
    try {
        const res = await fetch(`${API_URL}/students`);
        const { data } = await res.json();
        document.getElementById('totalStudentsStat').innerText = data.length;
        
        const tbody = document.querySelector('#studentsTable tbody');
        tbody.innerHTML = '';
        data.forEach(s => {
            tbody.innerHTML += `
                <tr>
                    <td><strong>${s.student_id}</strong></td>
                    <td>${s.name}</td>
                    <td>${s.course}</td>
                    <td><span class="badge badge-default">${s.room_no || 'None'}</span></td>
                    <td>${s.is_first_login ? '<span class="badge badge-warning">Pending Init</span>' : '<span class="badge badge-success">Active</span>'}</td>
                </tr>
            `;
        });
    } catch(err) {}
}

// Load Rooms
async function loadRooms() {
    try {
        const res = await fetch(`${API_URL}/rooms`);
        const { data } = await res.json();
        
        let active = 0;
        const tbody = document.querySelector('#roomsTable tbody');
        tbody.innerHTML = '';
        
        data.forEach(r => {
            if(r.occupied > 0) active++;
            let st = r.occupied >= r.capacity ? '<span class="badge badge-danger">Full</span>' : '<span class="badge badge-success">Available</span>';
            tbody.innerHTML += `
                <tr>
                    <td><strong>${r.room_id}</strong></td>
                    <td>${r.capacity}</td>
                    <td>${r.occupied}</td>
                    <td>${st}</td>
                </tr>
            `;
        });
        document.getElementById('roomsOccupiedStat').innerText = active;
    } catch(err) {}
}

async function allocateRoom() {
    const student_id = document.getElementById('allocateStudentId').value;
    const room_id = document.getElementById('allocateRoomId').value;
    
    if(!student_id || !room_id) {
        alert("Enter both IDs");
        return;
    }

    try {
        const res = await fetch(`${API_URL}/rooms/allocate`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ student_id, room_id })
        });
        const data = await res.json();
        if(data.success) {
            alert(data.message);
            loadRooms();
            loadStudents();
            document.getElementById('allocateStudentId').value = '';
            document.getElementById('allocateRoomId').value = '';
        } else {
            alert(data.message);
        }
    } catch(err) {
        alert("Server Error");
    }
}

async function autoAllocate() {
    if(!confirm("Automatically assign available rooms to all unassigned students?")) return;
    try {
        const res = await fetch(`${API_URL}/rooms/auto-allocate`, { method: 'POST' });
        const data = await res.json();
        alert(data.message);
        loadRooms();
        loadStudents();
    } catch(err) {
        alert("Server Error during allocation");
    }
}

// Load Fees
async function loadFees() {
    try {
        const res = await fetch(`${API_URL}/fees`);
        const { data } = await res.json();
        const tbody = document.querySelector('#feesTable tbody');
        tbody.innerHTML = '';
        data.forEach(f => {
            tbody.innerHTML += `
                <tr>
                    <td>#${f.fee_id}</td>
                    <td><strong>${f.student_id}</strong> - ${f.name}</td>
                    <td>Rs. ${f.amount}</td>
                    <td><span onclick="updateFeeStatus(${f.fee_id}, '${f.status}')" style="cursor:pointer">${getBadgeHTML(f.status)}</span></td>
                    <td>${f.date.substring(0, 10)}</td>
                </tr>
            `;
        });
    } catch(err) {}
}

async function updateFeeStatus(fee_id, status) {
    try {
        const res = await fetch(`${API_URL}/fees/update-status`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ fee_id, status: status === 'Pending' ? 'Paid' : 'Pending' })
        });
        const data = await res.json();
        if(data.success) {
            loadFees();
        }
    } catch(err) {}
}

// Load Staff
async function loadStaff() {
    try {
        const res = await fetch(`${API_URL}/staff`);
        const { data } = await res.json();
        document.getElementById('staffCountStat').innerText = data.length;
        const tbody = document.querySelector('#staffTable tbody');
        tbody.innerHTML = '';
        data.forEach(st => {
            tbody.innerHTML += `
                <tr>
                    <td><strong>${st.staff_id}</strong></td>
                    <td>${st.name}</td>
                    <td>${st.role}</td>
                    <td>${st.contact}</td>
                </tr>
            `;
        });
    } catch(err) {}
}

// Global UI Filter Table helper
function filterTable(tableId, inputId) {
    const input = document.getElementById(inputId);
    const filter = input.value.toLowerCase();
    const table = document.getElementById(tableId);
    if (!table) return;
    const tr = table.getElementsByTagName('tr');

    for (let i = 1; i < tr.length; i++) {
        let textContent = tr[i].textContent || tr[i].innerText;
        if (textContent.toLowerCase().indexOf(filter) > -1) {
            tr[i].style.display = "";
        } else {
            tr[i].style.display = "none";
        }
    }
}
