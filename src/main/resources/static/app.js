const API_BASE = '/api/payroll';
let currentSchedules = {};
let currentOverviewSchedules = [];
let currentAdvanceDetails = {};
let currentAdvanceRequests = {};
let cachedLocations = [];
let editingScheduleId = null;

// Format money to VND
const formatMoney = (amount) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
};

// Chuẩn hóa tiếng Việt không dấu để tìm kiếm nhanh
const normalizeVi = (str) => {
    if (!str) return '';
    return String(str)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
};

const escapeHtml = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

// ==========================================
// 0. INITIALIZATION
// ==========================================
async function loadLocations() {
    try {
        const res = await fetch(`${API_BASE}/locations`);
        if (!res.ok) return;
        const locations = await res.json();
        cachedLocations = locations;
        const select = document.getElementById('locationId');
        const prevSelected = select ? select.value : '';
        if (!select) return;
        if (locations.length === 0) {
            select.innerHTML = '<option value="">Chưa có địa điểm</option>';
            return;
        }
        select.innerHTML = locations.map(loc => `<option value="${loc.id}">${escapeHtml(loc.name)}</option>`).join('');
        if (prevSelected && locations.some(l => String(l.id) === String(prevSelected))) {
            select.value = prevSelected;
        }
    } catch (e) {
        console.error('Lỗi khi tải địa điểm', e);
    }
}

// ==========================================
// QUẢN LÝ ĐỊA ĐIỂM (CRUD MODAL)
// ==========================================
window.openLocationModal = async function() {
    const modal = document.getElementById('locationManagerModal');
    if (modal) modal.classList.remove('hidden');
    await loadLocations();
    renderLocationManagerList();
};

window.closeLocationModal = function() {
    const modal = document.getElementById('locationManagerModal');
    if (modal) modal.classList.add('hidden');
};

function renderLocationManagerList() {
    const container = document.getElementById('locationManagerList');
    if (!container) return;
    if (!cachedLocations || cachedLocations.length === 0) {
        container.innerHTML = '<p style="color: var(--text-secondary); font-size: 0.875rem; font-style: italic; text-align: center; padding: 1rem 0;">Chưa có địa điểm nào.</p>';
        return;
    }

    container.innerHTML = `
        <table class="dates-table" style="margin-top: 0;">
            <thead>
                <tr>
                    <th style="width: 60px;">ID</th>
                    <th>Tên địa điểm</th>
                    <th style="width: 135px; text-align: center;">Thao tác</th>
                </tr>
            </thead>
            <tbody>
                ${cachedLocations.map(loc => `
                    <tr>
                        <td><span class="badge badge-slate">#${loc.id}</span></td>
                        <td style="font-weight: 600; color: var(--text-primary);">${escapeHtml(loc.name)}</td>
                        <td style="display: flex; gap: 0.35rem; justify-content: center;">
                            <button type="button" class="action-btn action-btn-warning" onclick="renameLocationItem(${loc.id})">Sửa</button>
                            <button type="button" class="action-btn action-btn-danger" onclick="deleteLocationItem(${loc.id})">Xóa</button>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

const createLocationFormEl = document.getElementById('createLocationForm');
if (createLocationFormEl) {
    createLocationFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('newLocationName');
        const name = input.value.trim();
        if (!name) return;

        try {
            const res = await fetch(`${API_BASE}/locations`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name })
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.message || 'Không thể thêm địa điểm mới');
            }
            input.value = '';
            await loadLocations();
            renderLocationManagerList();
        } catch (err) {
            alert('Lỗi: ' + err.message);
        }
    });
}

window.renameLocationItem = async function(id) {
    const loc = cachedLocations.find(l => l.id === id);
    if (!loc) return;
    const newName = prompt('Nhập tên mới cho địa điểm:', loc.name);
    if (newName === null || !newName.trim() || newName.trim() === loc.name) return;

    try {
        const res = await fetch(`${API_BASE}/locations/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: newName.trim() })
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || 'Không thể cập nhật tên địa điểm');
        }
        await loadLocations();
        renderLocationManagerList();
    } catch (err) {
        alert('Lỗi: ' + err.message);
    }
};

window.deleteLocationItem = async function(id) {
    const loc = cachedLocations.find(l => l.id === id);
    const label = loc ? loc.name : `#${id}`;
    if (!confirm(`Bạn có chắc chắn muốn xóa địa điểm "${label}" không?`)) return;

    try {
        const res = await fetch(`${API_BASE}/locations/${id}`, { method: 'DELETE' });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.message || 'Không thể xóa địa điểm này');
        }
        await loadLocations();
        renderLocationManagerList();
    } catch (err) {
        alert('Lỗi: ' + err.message);
    }
};

async function loadEmployees() {
    try {
        const res = await fetch(`${API_BASE}/employees`);
        if (!res.ok) return;
        const employees = await res.json();
        const datalist = document.getElementById('employeeSuggestions');
        datalist.innerHTML = employees.map(emp => `<option value="${emp.id}">${emp.fullName} - ${emp.phoneNumber || 'Không có SĐT'}</option>`).join('');
    } catch (e) {
        console.error('Lỗi khi tải danh sách nhân viên', e);
    }
}

// Khởi tạo ngày tháng mặc định là tháng hiện tại
const now = new Date();
const currentMonth = now.getMonth() + 1;
const currentYear = now.getFullYear();

['overviewMonth', 'empMonth', 'month'].forEach(id => {
    if(document.getElementById(id)) document.getElementById(id).value = currentMonth;
});
['overviewYear', 'empYear', 'year'].forEach(id => {
    if(document.getElementById(id)) document.getElementById(id).value = currentYear;
});

// ==========================================
// REFRESH ALL DATA LOGIC
// ==========================================
window.refreshAllData = function() {
    const isAdmin = currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN');

    if (isAdmin) {
        loadLocations();
        loadEmployees();
    }
    loadAdvanceRequests();
    
    // Refresh Overview (chỉ Admin mới có quyền)
    if (isAdmin && document.getElementById('overviewMonth') && document.getElementById('overviewMonth').value) {
        document.getElementById('overviewForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }
    // Refresh Employee list (chỉ Admin mới có quyền)
    if (isAdmin && document.getElementById('empMonth') && document.getElementById('empMonth').value) {
        document.getElementById('employeesForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }
    // Refresh Payroll details
    if (document.getElementById('empId') && document.getElementById('empId').value) {
        document.getElementById('payrollForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }
};

// ==========================================
// NAVIGATION LOGIC
// ==========================================
const navItems = document.querySelectorAll('.nav-item');
const pages = document.querySelectorAll('.page-section');

window.switchPage = function(targetId, addToHistory = true) {
    // Hide all
    navItems.forEach(nav => nav.classList.remove('active'));
    pages.forEach(page => page.classList.remove('active'));
    
    // Show target
    const activeNav = document.querySelector(`.nav-item[data-target='${targetId}']`);
    if (activeNav) activeNav.classList.add('active');
    
    const targetPage = document.getElementById(targetId);
    if (targetPage) targetPage.classList.add('active');
    
    // Add to browser history
    if (addToHistory) {
        history.pushState({ pageId: targetId }, "", `#${targetId}`);
    }
};

navItems.forEach(item => {
    item.addEventListener('click', () => {
        const targetId = item.getAttribute('data-target');
        switchPage(targetId);
    });
});

window.addEventListener('popstate', (event) => {
    if (event.state && event.state.pageId) {
        switchPage(event.state.pageId, false);
    } else {
        const hash = window.location.hash.replace('#', '');
        if (hash && document.getElementById(hash)) {
            switchPage(hash, false);
        } else {
            // Default based on role
            const defaultPage = (currentUser && !currentUser.roles.includes('ROLE_ADMIN')) ? 'payroll-page' : 'overview-page';
            switchPage(defaultPage, false);
        }
    }
});


// ==========================================
// 1. TỔNG QUAN THÁNG + BỘ LỌC & TÌM KIẾM
// ==========================================
function renderOverviewSchedulesTable() {
    const tbody = document.getElementById('overviewSchedulesTbody');
    const summaryEl = document.getElementById('overviewFilterSummary');
    if (!tbody) return;

    const statusFilter = document.getElementById('filterOverviewStatus')?.value || 'ALL';
    const locationFilter = document.getElementById('filterOverviewLocation')?.value || 'ALL';
    const shiftFilter = document.getElementById('filterOverviewShift')?.value || 'ALL';
    const empQuery = normalizeVi(document.getElementById('filterOverviewEmployee')?.value || '');

    const filtered = currentOverviewSchedules.filter(s => {
        if (statusFilter !== 'ALL' && s.paymentStatus !== statusFilter) return false;
        if (locationFilter !== 'ALL' && (s.locationName || '') !== locationFilter) return false;
        if (shiftFilter !== 'ALL' && s.shift !== shiftFilter) return false;
        if (empQuery) {
            const matchedEmp = (s.employees || []).some(emp =>
                normalizeVi(emp.employeeId).includes(empQuery) ||
                normalizeVi(emp.fullName).includes(empQuery)
            );
            const matchedLoc = normalizeVi(s.locationName).includes(empQuery);
            if (!matchedEmp && !matchedLoc) return false;
        }
        return true;
    });

    const isFiltered = statusFilter !== 'ALL' || locationFilter !== 'ALL' || shiftFilter !== 'ALL' || empQuery !== '';
    if (summaryEl) {
        if (isFiltered) {
            const sumRevenue = filtered.reduce((acc, s) => acc + (s.thanhTien || 0), 0);
            const sumProfit = filtered.reduce((acc, s) => acc + (s.tienCat || 0), 0);
            summaryEl.style.display = 'flex';
            summaryEl.innerHTML = `
                <span>🔍 Đang lọc: <strong>${filtered.length}/${currentOverviewSchedules.length}</strong> ca</span>
                <span>• Doanh thu lọc: <strong style="color: #7c3aed;">${formatMoney(sumRevenue)}</strong></span>
                <span>• Tiền cắt lọc: <strong style="color: var(--success);">${formatMoney(sumProfit)}</strong></span>
            `;
        } else {
            summaryEl.style.display = 'none';
        }
    }

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="11" style="text-align: center; padding: 1.5rem; color: var(--text-secondary); font-style: italic;">Không có ca làm việc nào khớp bộ lọc.</td></tr>';
        return;
    }

    let currentDate = '';
    let isEvenDay = false;

    tbody.innerHTML = filtered.map(s => {
        if (s.workDate !== currentDate) {
            currentDate = s.workDate;
            isEvenDay = !isEvenDay;
        }
        const rowClass = isEvenDay ? 'alt-row' : '';

        let shiftBadge = `<span class="badge badge-slate">${escapeHtml(s.shift || '')}</span>`;
        if (s.shift === 'SÁNG') shiftBadge = `<span class="badge badge-warning">SÁNG</span>`;
        else if (s.shift === 'CHIỀU') shiftBadge = `<span class="badge badge-info">CHIỀU</span>`;
        else if (s.shift === 'TỐI') shiftBadge = `<span class="badge badge-purple">TỐI</span>`;

        const locHtml = s.locationName ? `<span class="badge badge-slate">${escapeHtml(s.locationName)}</span>` : '<span style="color: var(--text-muted);">-</span>';
        const isPaid = s.paymentStatus === 'ĐÃ NHẬN';

        return `
        <tr class="${rowClass}">
            <td style="font-weight: 600; color: var(--text-primary);">${s.workDate}</td>
            <td>${shiftBadge}</td>
            <td>${locHtml}</td>
            <td class="text-center" style="font-weight: 700; color: var(--primary);">${s.quantity || 0}</td>
            <td class="format-money text-right" style="color: #4f46e5; font-weight: 500;">${formatMoney(s.luongNhanVien)}</td>
            <td class="text-center" style="font-weight: 600;">${s.casualWorkerCount || 0}</td>
            <td class="format-money text-right" style="color: #e11d48;">${formatMoney(s.casualWage)}</td>
            <td class="format-money text-right" style="font-weight: 600; color: var(--text-primary);">${formatMoney(s.thanhTien)}</td>
            <td class="format-money text-right" style="color: var(--success); font-weight: 700;">${formatMoney(s.tienCat)}</td>
            <td class="text-center">
                <select class="status-select ${isPaid ? 'status-paid' : 'status-unpaid'}" data-id="${s.id}">
                    <option value="CHƯA NHẬN" ${!isPaid ? 'selected' : ''}>CHƯA NHẬN</option>
                    <option value="ĐÃ NHẬN" ${isPaid ? 'selected' : ''}>ĐÃ NHẬN</option>
                </select>
            </td>
            <td style="display: flex; gap: 0.3rem; justify-content: center;">
                <button type="button" class="action-btn action-btn-primary" onclick="showScheduleDetails(${s.id})" title="Xem chi tiết">Xem</button>
                <button type="button" class="action-btn action-btn-info" onclick="duplicateWorkSchedule(${s.id})" title="Nhân bản thành ca mới">Nhân bản</button>
                <button type="button" class="action-btn action-btn-warning" onclick="editWorkSchedule(${s.id})" title="Sửa ca làm việc">Sửa</button>
                <button type="button" class="action-btn action-btn-danger" onclick="deleteWorkSchedule(${s.id})" title="Xóa ca làm việc">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                </button>
            </td>
        </tr>
        `;
    }).join('');

    // Gắn sự kiện thay đổi trạng thái
    tbody.querySelectorAll('.status-select').forEach(selectEl => {
        selectEl.addEventListener('change', async (event) => {
            const scheduleId = event.target.getAttribute('data-id');
            const newStatus = event.target.value;
            try {
                const updateRes = await fetch(`${API_BASE}/work-schedules/${scheduleId}/status?status=${encodeURIComponent(newStatus)}`, { method: 'PUT' });
                if (!updateRes.ok) throw new Error('Không thể cập nhật trạng thái');

                if (newStatus === 'ĐÃ NHẬN') {
                    event.target.className = 'status-select status-paid';
                } else {
                    event.target.className = 'status-select status-unpaid';
                }
                const targetSchedule = currentSchedules[scheduleId];
                if (targetSchedule) targetSchedule.paymentStatus = newStatus;
            } catch (err) {
                alert(err.message);
                event.target.value = newStatus === 'ĐÃ NHẬN' ? 'CHƯA NHẬN' : 'ĐÃ NHẬN';
            }
        });
    });
}

window.quickFilterUnpaid = function() {
    const statusEl = document.getElementById('filterOverviewStatus');
    if (statusEl) {
        statusEl.value = statusEl.value === 'CHƯA NHẬN' ? 'ALL' : 'CHƯA NHẬN';
        renderOverviewSchedulesTable();
    }
};

window.resetOverviewFilters = function() {
    if (document.getElementById('filterOverviewStatus')) document.getElementById('filterOverviewStatus').value = 'ALL';
    if (document.getElementById('filterOverviewLocation')) document.getElementById('filterOverviewLocation').value = 'ALL';
    if (document.getElementById('filterOverviewShift')) document.getElementById('filterOverviewShift').value = 'ALL';
    if (document.getElementById('filterOverviewEmployee')) document.getElementById('filterOverviewEmployee').value = '';
    renderOverviewSchedulesTable();
};

document.getElementById('overviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const month = document.getElementById('overviewMonth').value;
    const year = document.getElementById('overviewYear').value;
    const resultBox = document.getElementById('overviewResult');
    
    try {
        const res = await fetch(`${API_BASE}/reports/monthly-overview?month=${month}&year=${year}`);
        if (!res.ok) throw new Error('Không tìm thấy dữ liệu hoặc có lỗi xảy ra');
        const data = await res.json();

        // Reset cache mỗi lần tải tháng mới để tránh phình bộ nhớ
        currentSchedules = {};
        currentOverviewSchedules = data.schedules || [];
        currentOverviewSchedules.forEach(s => { currentSchedules[s.id] = s; });

        const uniqueLocations = [...new Set(currentOverviewSchedules.map(s => s.locationName).filter(Boolean))].sort();
        const unpaidCount = currentOverviewSchedules.filter(s => s.paymentStatus === 'CHƯA NHẬN').length;

        let schedulesHtml = '';
        if (currentOverviewSchedules.length > 0) {
            schedulesHtml = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 2rem; margin-bottom: 0.75rem; flex-wrap: wrap; gap: 0.5rem;">
                    <h3 style="margin: 0; font-size: 1.15rem; color: var(--text-primary);">Danh Sách Ca Trong Tháng (${currentOverviewSchedules.length} ca)</h3>
                    <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                        <button type="button" class="action-btn action-btn-warning" style="padding: 5px 12px; font-size: 0.8rem;" onclick="quickFilterUnpaid()">
                            💰 Công Nợ (${unpaidCount})
                        </button>
                        <button type="button" class="btn-secondary" style="padding: 5px 12px; font-size: 0.8rem;" onclick="document.getElementById('overviewForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))">
                            🔄 Làm Mới
                        </button>
                    </div>
                </div>

                <!-- Thanh bộ lọc nhanh -->
                <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; margin-bottom: 0.85rem; padding: 0.75rem; background: var(--bg-color); border: 1px solid var(--border-color); border-radius: var(--radius-md);">
                    <select id="filterOverviewStatus" onchange="renderOverviewSchedulesTable()" style="padding: 0.45rem 0.65rem; border-radius: 6px; border: 1px solid var(--border-color); font-size: 0.85rem; background: white;">
                        <option value="ALL">Tất cả trạng thái</option>
                        <option value="CHƯA NHẬN">⚠️ CHƯA NHẬN (Công nợ)</option>
                        <option value="ĐÃ NHẬN">✅ ĐÃ NHẬN</option>
                    </select>
                    <select id="filterOverviewLocation" onchange="renderOverviewSchedulesTable()" style="padding: 0.45rem 0.65rem; border-radius: 6px; border: 1px solid var(--border-color); font-size: 0.85rem; background: white;">
                        <option value="ALL">Tất cả địa điểm</option>
                        ${uniqueLocations.map(loc => `<option value="${escapeHtml(loc)}">${escapeHtml(loc)}</option>`).join('')}
                    </select>
                    <select id="filterOverviewShift" onchange="renderOverviewSchedulesTable()" style="padding: 0.45rem 0.65rem; border-radius: 6px; border: 1px solid var(--border-color); font-size: 0.85rem; background: white;">
                        <option value="ALL">Tất cả ca</option>
                        <option value="SÁNG">SÁNG</option>
                        <option value="CHIỀU">CHIỀU</option>
                        <option value="TỐI">TỐI</option>
                    </select>
                    <input type="text" id="filterOverviewEmployee" oninput="renderOverviewSchedulesTable()" placeholder="🔎 Tìm tên / mã NV hoặc địa điểm..." style="flex: 1; min-width: 180px; padding: 0.45rem 0.75rem; border-radius: 6px; border: 1px solid var(--border-color); font-size: 0.85rem;">
                    <button type="button" class="btn-secondary" onclick="resetOverviewFilters()" style="padding: 0.45rem 0.75rem; font-size: 0.8rem;">✕ Xóa lọc</button>
                </div>

                <div id="overviewFilterSummary" style="display: none; gap: 1rem; flex-wrap: wrap; align-items: center; margin-bottom: 0.75rem; padding: 0.5rem 0.85rem; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; font-size: 0.85rem; color: #1e40af;"></div>

                <table class="dates-table">
                    <thead>
                        <tr>
                            <th>Ngày</th>
                            <th>Ca</th>
                            <th>Địa điểm</th>
                            <th class="text-center">Số NV đám</th>
                            <th class="text-right">Lương cố định</th>
                            <th class="text-center">Số NV ngoài</th>
                            <th class="text-right">Lương ngoài</th>
                            <th class="text-right">Doanh thu</th>
                            <th class="text-right">Tiền cắt</th>
                            <th class="text-center">Trạng thái</th>
                            <th class="text-center">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody id="overviewSchedulesTbody"></tbody>
                </table>
            `;
        } else {
            schedulesHtml = '<p style="color: var(--text-secondary); font-size: 0.875rem; margin-top: 1rem; font-style: italic;">Chưa có ca làm việc nào trong tháng này.</p>';
        }

        resultBox.innerHTML = `
            <div class="metric-grid">
                <div class="metric-card">
                    <div class="metric-card-label">Tổng Doanh Thu (Tiền Đám)</div>
                    <div class="metric-card-value format-money" style="color: #7c3aed;">${formatMoney(data.tongTienDam)}</div>
                    <div class="metric-card-sub">Tổng thu từ tất cả các ca</div>
                </div>
                <div class="metric-card">
                    <div class="metric-card-label">Lương NV Cố Định (Ghi sổ)</div>
                    <div class="metric-card-value format-money" style="color: #4f46e5;">${formatMoney(data.tongTienTraNhanVien)}</div>
                    <div class="metric-card-sub">Tổng công của NV hệ thống</div>
                </div>
                <div class="metric-card">
                    <div class="metric-card-label">Tổng Tiền Cắt (Lợi Nhuận Gốc)</div>
                    <div class="metric-card-value format-money" style="color: var(--success);">${formatMoney(data.tongTienCat)}</div>
                    <div class="metric-card-sub">= Doanh thu - Lương NV - Chi phí</div>
                </div>
                <div class="metric-card">
                    <div class="metric-card-label">Lương Thuê Ngoài</div>
                    <div class="metric-card-value format-money" style="color: #e11d48;">${formatMoney(data.tongLuongThueNgoai)}</div>
                    <div class="metric-card-sub">Chi trả NV ngoài tức thì</div>
                </div>
                
                <div class="metric-card">
                    <div class="metric-card-label">Công Nợ (Khách Chưa Trả)</div>
                    <div class="metric-card-value format-money" style="color: #d97706;">${formatMoney(data.congNo)}</div>
                    <div class="metric-card-sub">Các ca có trạng thái CHƯA NHẬN</div>
                </div>
                <div class="metric-card">
                    <div class="metric-card-label">Tiền Thực Đã Thu Về</div>
                    <div class="metric-card-value format-money" style="color: #0284c7;">${formatMoney(data.soTienDaNhan)}</div>
                    <div class="metric-card-sub">Các ca có trạng thái ĐÃ NHẬN</div>
                </div>
                <div class="metric-card">
                    <div class="metric-card-label">Đã Ứng / Trả NV Cố Định</div>
                    <div class="metric-card-value format-money" style="color: #db2777;">${formatMoney(data.tongDaTraNhanVien)}</div>
                    <div class="metric-card-sub">Tiền mặt/chuyển khoản đã xuất</div>
                </div>

                <div class="metric-card hero-profit">
                    <div class="metric-card-label">TỒN CUỐI KỲ (Tiền Thực Tế Còn Lại Trong Túi)</div>
                    <div class="metric-card-value format-money">${formatMoney(data.tonCuoiKi)}</div>
                    <div class="metric-card-sub">= (Tiền Thực Đã Thu Về) - (Lương Thuê Ngoài + Đã Ứng/Trả NV Cố Định)</div>
                </div>
            </div>
            ${schedulesHtml}
        `;
        resultBox.classList.remove('hidden');

        if (currentOverviewSchedules.length > 0) {
            renderOverviewSchedulesTable();
        }
    } catch (error) {
        resultBox.innerHTML = `<p style="color: var(--danger)">${error.message}</p>`;
        resultBox.classList.remove('hidden');
    }
});


// ==========================================
// 1.5. DANH SÁCH TẤT CẢ NHÂN VIÊN
// ==========================================
document.getElementById('employeesForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const month = document.getElementById('empMonth').value;
    const year = document.getElementById('empYear').value;
    const resultBox = document.getElementById('employeesResult');
    
    try {
        const res = await fetch(`${API_BASE}/reports/employees?month=${month}&year=${year}`);
        if (!res.ok) throw new Error('Lỗi khi tải danh sách nhân viên');
        const data = await res.json();
        
        if (data.length === 0) {
            resultBox.innerHTML = '<p style="color: var(--text-secondary);">Chưa có nhân viên nào trong hệ thống.</p>';
        } else {
            let totalTongLuong = 0;
            let totalDaUng = 0;
            let totalThucNhan = 0;
            
            const tbodyHtml = data.map(emp => {
                totalTongLuong += emp.totalWage;
                totalDaUng += emp.totalAdvance;
                totalThucNhan += emp.actualReceived;
                
                return `
                <tr class="clickable-emp-row" onclick="showEmployeeDetailModal('${emp.id}', ${month}, ${year})" title="Bấm để xem chi tiết & bảng lương nhân viên ${emp.fullName}">
                    <td><span class="clickable-emp-badge">#${emp.id}</span></td>
                    <td><span class="clickable-emp-name">${emp.fullName}</span></td>
                    <td>${emp.phoneNumber ? `<span style="font-weight: 500; color: #0284c7; white-space: nowrap;">📱 ${emp.phoneNumber}</span>` : `<span style="color: var(--text-secondary); font-style: italic; font-size: 0.8rem;">Chưa có</span>`}</td>
                    <td class="format-money" style="color: #6366f1">${formatMoney(emp.totalWage)}</td>
                    <td class="format-money" style="color: var(--danger)">${formatMoney(emp.totalAdvance)}</td>
                    <td class="format-money" style="color: ${emp.actualReceived < 0 ? 'var(--danger)' : 'var(--success)'}; font-weight: bold;">
                        ${formatMoney(emp.actualReceived)}
                    </td>
                    <td style="display: flex; gap: 0.35rem; justify-content: flex-start; align-items: center;" onclick="event.stopPropagation();">
                        <button type="button" class="action-btn action-btn-primary" onclick="showEmployeeDetailModal('${emp.id}', ${month}, ${year})" title="Xem chi tiết lương">
                            Chi tiết
                        </button>
                        <button type="button" class="action-btn action-btn-warning" onclick="openEditEmployeeModal('${emp.id}')" title="Sửa thông tin hồ sơ nhân viên">
                            Sửa
                        </button>
                        <button type="button" class="action-btn action-btn-info" onclick="confirmResetPassword('${emp.id}', '${emp.fullName}')" title="Đặt lại mật khẩu về mặc định 123456">
                            Reset MK
                        </button>
                        <button type="button" class="action-btn action-btn-danger" onclick="deleteEmployee('${emp.id}', '${emp.fullName}')" title="Xóa nhân viên">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                        </button>
                    </td>
                </tr>
                `;
            }).join('');
            
            resultBox.innerHTML = `
                <table class="dates-table" style="margin-top: 1rem;">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Họ Tên</th>
                            <th>SĐT (Zalo)</th>
                            <th>Tổng Lương (Ghi Sổ)</th>
                            <th>Đã Ứng / Trả</th>
                            <th>Thực Nhận (Còn Lại)</th>
                            <th>Thao Tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tbodyHtml}
                    </tbody>
                    <tfoot style="background: rgba(255,255,255,0.05); font-weight: bold;">
                        <tr>
                            <td colspan="3" style="text-align: right; padding: 1rem;">TỔNG CỘNG TẤT CẢ NV:</td>
                            <td class="format-money" style="color: #6366f1">${formatMoney(totalTongLuong)}</td>
                            <td class="format-money" style="color: var(--danger)">${formatMoney(totalDaUng)}</td>
                            <td class="format-money" style="color: var(--success)">${formatMoney(totalThucNhan)}</td>
                            <td></td>
                        </tr>
                    </tfoot>
                </table>
            `;
        }
        resultBox.classList.remove('hidden');
    } catch (error) {
        resultBox.innerHTML = `<p style="color: var(--danger)">${error.message}</p>`;
        resultBox.classList.remove('hidden');
    }
});

document.getElementById('createEmpForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const resultBox = document.getElementById('createEmpResult');
    const payload = {
        id: document.getElementById('newEmpId').value,
        fullName: document.getElementById('newEmpName').value,
        phoneNumber: document.getElementById('newEmpPhone').value,
        bankName: document.getElementById('newEmpBankName').value,
        bankAccountNumber: document.getElementById('newEmpBankAcc').value,
        isActive: true
    };
    
    try {
        const res = await fetch(`${API_BASE}/employees`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('Không thể tạo nhân viên mới');
        const newId = await res.text();
        
        resultBox.innerHTML = `
            <div style="text-align: center;">
                <p style="color: var(--success); font-size: 1.1rem; font-weight: bold; margin-bottom: 0.5rem;">Tạo thành công!</p>
                <p>Mã nhân viên mới: <strong>#${newId}</strong> - Tên: <strong>${payload.fullName}</strong></p>
            </div>
        `;
        resultBox.classList.remove('hidden');
        
        // Clear input
        document.getElementById('newEmpId').value = '';
        document.getElementById('newEmpName').value = '';
        document.getElementById('newEmpPhone').value = '';
        
        // Cập nhật lại toàn bộ dữ liệu
        refreshAllData();
    } catch (error) {
        resultBox.innerHTML = `<p style="color: var(--danger)">${error.message}</p>`;
        resultBox.classList.remove('hidden');
    }
});

// ==========================================
// 2. BÁO CÁO LƯƠNG NHÂN VIÊN
// ==========================================
function getOptimalPayDate(yearStr, monthStr) {
    const y = parseInt(yearStr);
    const m = parseInt(monthStr);
    const today = new Date();
    const currentY = today.getFullYear();
    const currentM = today.getMonth() + 1;

    if (y === currentY && m === currentM) {
        const td = String(today.getDate()).padStart(2, '0');
        const tm = String(currentM).padStart(2, '0');
        return `${currentY}-${tm}-${td}`;
    } else {
        const lastDay = new Date(y, m, 0).getDate();
        return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    }
}

document.getElementById('payrollForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const empId = document.getElementById('empId').value;
    const month = document.getElementById('month').value;
    const year = document.getElementById('year').value;
    const resultBox = document.getElementById('payrollResult');
    
    try {
        const res = await fetch(`${API_BASE}/reports/monthly?employeeId=${empId}&month=${month}&year=${year}`);
        if (!res.ok) throw new Error('Không tìm thấy dữ liệu hoặc có lỗi xảy ra');
        const data = await res.json();
        
        let datesHtml = '';
        if (data.workDetails && data.workDetails.length > 0) {
            datesHtml = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 1.5rem; margin-bottom: 0.5rem;">
                    <h4 style="margin: 0; font-size: 1rem; color: var(--text-primary);">Chi Tiết Các Ngày Đi Làm:</h4>
                    <span style="font-size: 0.8rem; color: var(--primary); font-style: italic;">💡 Bấm vào dòng để xem chi tiết ca làm việc</span>
                </div>
                <table class="dates-table">
                    <thead>
                        <tr>
                            <th>Ngày làm</th>
                            <th>Ca</th>
                            <th class="text-right">Mức lương</th>
                            <th style="width: 85px; text-align: center;">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.workDetails.map(d => {
                            let shiftBadge = `<span class="badge badge-slate">${d.shift || ''}</span>`;
                            if (d.shift === 'SÁNG') shiftBadge = `<span class="badge badge-warning">SÁNG</span>`;
                            else if (d.shift === 'CHIỀU') shiftBadge = `<span class="badge badge-info">CHIỀU</span>`;
                            else if (d.shift === 'TỐI') shiftBadge = `<span class="badge badge-purple">TỐI</span>`;
                            else if (d.shift === 'TỔNG TIỀN CẮT THÁNG') shiftBadge = `<span class="badge badge-emerald">TIỀN CẮT</span>`;

                            const clickAttr = d.scheduleId ? `class="clickable-emp-row" onclick="showScheduleDetails(${d.scheduleId})" style="cursor: pointer;" title="Bấm để xem chi tiết ca làm việc #${d.scheduleId}"` : '';
                            const actionTd = d.scheduleId ? `
                                <td style="text-align: center;" onclick="event.stopPropagation();">
                                    <button type="button" class="action-btn action-btn-primary" onclick="showScheduleDetails(${d.scheduleId})" title="Xem ca">Xem Ca</button>
                                </td>
                            ` : '<td style="text-align: center; color: var(--text-muted);">-</td>';
                            return `
                            <tr ${clickAttr}>
                                <td style="font-weight: 600; color: var(--text-primary);">${d.workDate}</td>
                                <td>${shiftBadge}</td>
                                <td class="format-money text-right" style="font-weight: 600; color: #4f46e5;">${formatMoney(d.wage)}</td>
                                ${actionTd}
                            </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;
        } else {
            datesHtml = '<p style="color: var(--text-secondary); font-size: 0.875rem; margin-top: 1rem;">Không có ngày làm việc nào trong tháng này.</p>';
        }

        let advancesHtml = '';
        if (data.advanceDetails && data.advanceDetails.length > 0) {
            const isAdmin = currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN');
            data.advanceDetails.forEach(a => {
                currentAdvanceDetails[a.id] = a;
            });
            advancesHtml = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 2rem; margin-bottom: 0.5rem;">
                    <h4 style="margin: 0; color: var(--text-secondary);">Lịch sử Thanh toán / Ứng lương:</h4>
                    ${isAdmin ? '<span style="font-size: 0.8rem; color: #c084fc; font-style: italic;">💡 Bấm vào dòng để sửa ngày / số tiền</span>' : ''}
                </div>
                <table class="dates-table">
                    <thead>
                        <tr>
                            <th>Mã phiếu</th>
                            <th>Ngày thanh toán</th>
                            <th>Số tiền</th>
                            <th>Ghi chú</th>
                            ${isAdmin ? '<th class="text-center" style="width: 80px;">Thao tác</th>' : ''}
                        </tr>
                    </thead>
                    <tbody>
                        ${data.advanceDetails.map(a => {
                            const clickAttr = isAdmin ? `onclick="openEditAdvanceModal(${a.id})" style="cursor: pointer;" title="Bấm để chỉnh sửa phiếu #${a.id}"` : '';
                            const actionTd = isAdmin ? `
                                <td class="text-center" onclick="event.stopPropagation();">
                                    <button type="button" class="action-btn action-btn-warning" onclick="openEditAdvanceModal(${a.id})" title="Chỉnh sửa">Sửa</button>
                                </td>
                            ` : '';
                            return `
                            <tr ${clickAttr}>
                                <td>#${a.id}</td>
                                <td><strong style="color: #38bdf8;">${a.advanceDate}</strong></td>
                                <td class="format-money" style="color: var(--danger); font-weight: bold;">${formatMoney(a.amount)}</td>
                                <td style="font-size: 0.85rem">${a.notes || ''}</td>
                                ${actionTd}
                            </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;
        }

        const isNegative = data.actualReceived < 0;

        let qrBtnHtml = '';
        if (data.actualReceived > 0 && currentUser && currentUser.roles.includes('ROLE_ADMIN')) {
            const bName = data.bankName ? `'${data.bankName}'` : 'null';
            const bAcc = data.bankAccountNumber ? `'${data.bankAccountNumber}'` : 'null';
            qrBtnHtml = `
                <button type="button" class="btn-primary" style="background: var(--primary); margin-top: 1rem;" 
                    onclick="showQrModal(${bName}, ${bAcc}, ${data.actualReceived}, 'Thanh toan luong ${empId}', () => { 
                        document.getElementById('payAmount').value = ${data.actualReceived};
                        document.getElementById('payNotes').value = 'Thanh toán lương tháng ${month}/${year}';
                        
                        // Xử lý chốt sổ: Lùi ngày thanh toán về ngày cuối cùng của tháng nếu đang xem tháng cũ, hoặc hôm nay nếu xem tháng hiện tại
                        document.getElementById('payDate').value = getOptimalPayDate('${year}', '${month}');
                        
                        document.getElementById('payForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
                        
                        setTimeout(() => {
                            document.getElementById('payrollForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                            
                            // Reset lại ngày hôm nay cho các lần ứng tiền bình thường
                            const today = new Date();
                            const ty = today.getFullYear();
                            const tm = String(today.getMonth() + 1).padStart(2, '0');
                            const td = String(today.getDate()).padStart(2, '0');
                            document.getElementById('payDate').value = \`\${ty}-\${tm}-\${td}\`;
                        }, 500);
                    })">
                    <span class="icon">📱</span> Hiển Thị Mã QR Thanh Toán
                </button>
            `;
        }

        resultBox.innerHTML = `
            <div class="result-item"><span>Tổng Lương (Từ các ca):</span> <span class="format-money">${formatMoney(data.totalWage)}</span></div>
            <div class="result-item"><span>Đã Tạm Ứng:</span> <span class="format-money">${formatMoney(data.totalAdvance)}</span></div>
            <div class="result-item highlight ${isNegative ? 'danger' : ''}" style="display: flex; justify-content: space-between; align-items: center;">
                <span>Thực Nhận:</span> 
                <span class="format-money">${formatMoney(data.actualReceived)}</span>
            </div>
            ${qrBtnHtml}
            ${datesHtml}
            ${advancesHtml}
        `;
        resultBox.classList.remove('hidden');

        // Tự động điền ID nhân viên vào form thanh toán bên dưới
        document.getElementById('payEmpId').value = empId;
        
        // Tự động chỉnh ngày thanh toán thủ công về đúng kỳ lương
        document.getElementById('payDate').value = getOptimalPayDate(year, month);
        
    } catch (error) {
        resultBox.innerHTML = `<p style="color: var(--danger)">${error.message}</p>`;
        resultBox.classList.remove('hidden');
    }
});

// Set ngày thanh toán mặc định là hôm nay
document.getElementById('payDate').value = new Date().toISOString().split('T')[0];

document.getElementById('payForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const resultBox = document.getElementById('payResult');

    if (window.isZaloBotLoggedIn === false) {
        const proceed = confirm(`⚠️ CẢNH BÁO: Zalo Bot hiện đang ngắt kết nối!\nNhân viên sẽ KHÔNG nhận được tin nhắn xác nhận qua Zalo.\n\nBạn có muốn tiếp tục lưu thanh toán không?`);
        if (!proceed) {
            openZaloModal();
            return;
        }
    }
    
    const payload = {
        employeeId: document.getElementById('payEmpId').value,
        amount: parseFloat(document.getElementById('payAmount').value),
        advanceDate: document.getElementById('payDate').value,
        notes: document.getElementById('payNotes').value
    };

    try {
        const res = await fetch(`${API_BASE}/advance-payments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`Không thể tạo phiếu thanh toán. Backend báo lỗi: ${errText}`);
        }
        const newId = await res.json();
        
        resultBox.innerHTML = `
            <div style="text-align: center;">
                <p style="color: var(--success); font-size: 1.1rem; font-weight: bold; margin-bottom: 0.5rem;">Thanh toán thành công!</p>
                <p>Mã phiếu: <strong>#${newId}</strong>. Đã trừ vào Thực Nhận.</p>
            </div>
        `;
        resultBox.classList.remove('hidden');
        
        // Cập nhật lại toàn bộ dữ liệu
        refreshAllData();
        
        // Clear input
        document.getElementById('payAmount').value = '';
        document.getElementById('payNotes').value = '';
    } catch (error) {
        resultBox.innerHTML = `<p style="color: var(--danger)">${error.message}</p>`;
        resultBox.classList.remove('hidden');
    }
});

// ==========================================
// CHỈNH SỬA / XÓA PHIẾU ỨNG LƯƠNG
// ==========================================
window.openEditAdvanceModal = function(id) {
    if (!currentUser || !currentUser.roles || !currentUser.roles.includes('ROLE_ADMIN')) {
        return;
    }
    const a = currentAdvanceDetails[id];
    if (!a) return;

    document.getElementById('editAdvanceId').value = a.id;
    document.getElementById('editAdvanceIdDisplay').innerText = `#${a.id}`;
    document.getElementById('editAdvanceDate').value = a.advanceDate;
    document.getElementById('editAdvanceAmount').value = a.amount;
    document.getElementById('editAdvanceNotes').value = a.notes || '';

    const modal = document.getElementById('editAdvanceModal');
    if (modal) modal.classList.remove('hidden');
};

window.closeEditAdvanceModal = function() {
    const modal = document.getElementById('editAdvanceModal');
    if (modal) modal.classList.add('hidden');
};

window.deleteCurrentAdvance = async function() {
    const id = document.getElementById('editAdvanceId').value;
    if (!id) return;
    if (!confirm(`Bạn có chắc chắn muốn xóa phiếu ứng lương #${id} không?\nSố tiền này sẽ được cộng trả lại vào phần Thực Nhận của nhân viên!`)) {
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/advance-payments/${id}`, {
            method: 'DELETE'
        });
        if (!res.ok) throw new Error('Không thể xóa phiếu ứng lương');
        alert(`Đã xóa thành công phiếu ứng lương #${id}!`);
        closeEditAdvanceModal();
        refreshAllData();
    } catch (e) {
        alert('Lỗi: ' + e.message);
    }
};

const editAdvanceForm = document.getElementById('editAdvanceForm');
if (editAdvanceForm) {
    editAdvanceForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('editAdvanceId').value;
        const advanceDate = document.getElementById('editAdvanceDate').value;
        const amount = parseFloat(document.getElementById('editAdvanceAmount').value);
        const notes = document.getElementById('editAdvanceNotes').value;

        if (!id || !advanceDate || isNaN(amount) || amount <= 0) {
            alert('Vui lòng nhập đầy đủ ngày và số tiền hợp lệ!');
            return;
        }

        try {
            const res = await fetch(`${API_BASE}/advance-payments/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ advanceDate, amount, notes })
            });
            if (!res.ok) {
                const errText = await res.text();
                throw new Error(errText || 'Lỗi khi cập nhật phiếu ứng lương');
            }

            alert(`Cập nhật thành công phiếu ứng lương #${id}!`);
            closeEditAdvanceModal();
            refreshAllData();
        } catch (err) {
            alert('Lỗi: ' + err.message);
        }
    });
}


// ==========================================
// 3. TỔNG KẾT CA LÀM VIỆC
// ==========================================
document.getElementById('summaryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const scheduleId = document.getElementById('scheduleId').value;
    const resultBox = document.getElementById('summaryResult');
    
    try {
        const res = await fetch(`${API_BASE}/work-schedules/${scheduleId}/summary`);
        if (!res.ok) throw new Error('Không tìm thấy ca làm việc');
        const data = await res.json();
        
        resultBox.innerHTML = `
            <div class="result-item"><span>Ngày làm:</span> <span>${data.workDate} (${data.shift})</span></div>
            <div class="result-item"><span>Địa điểm:</span> <span>${data.locationName}</span></div>
            <div class="result-item"><span>Trạng thái:</span> <span style="color: var(--success)">${data.paymentStatus}</span></div>
            <hr style="border: 0; border-top: 1px dashed var(--border-color); margin: 1rem 0;">
            <div class="result-item"><span>Doanh thu (Thành tiền):</span> <span class="format-money">${formatMoney(data.thanhTien)}</span></div>
            <div class="result-item"><span>Lương trả nhân viên:</span> <span class="format-money">${formatMoney(data.luongNhanVien)}</span></div>
            <div class="result-item highlight"><span>Tiền cắt (Lợi nhuận):</span> <span class="format-money">${formatMoney(data.tienCat)}</span></div>
        `;
        resultBox.classList.remove('hidden');
    } catch (error) {
        resultBox.innerHTML = `<p style="color: var(--danger)">${error.message}</p>`;
        resultBox.classList.remove('hidden');
    }
});


// ==========================================
// 4. TẠO CA MỚI VÀ TÍNH LƯƠNG TRỰC TIẾP
// ==========================================
function calculateLiveWage() {
    let total = 0;
    document.querySelectorAll('.emp-wage-input').forEach(input => {
        if (input.value) total += parseFloat(input.value);
    });
    const unitPrice = parseFloat(document.getElementById('unitPrice')?.value || 0);
    const quantity = parseInt(document.getElementById('quantity')?.value || 0, 10);
    const casualWage = parseFloat(document.getElementById('casualWage')?.value || 0);
    const mealAllowance = parseFloat(document.getElementById('mealAllowance')?.value || 0);
    const revenue = unitPrice * quantity;
    const profit = revenue - total - casualWage - mealAllowance;

    document.getElementById('liveTotalWage').innerHTML = `
        <div style="display: flex; gap: 1.25rem; flex-wrap: wrap; align-items: center;">
            <span>Doanh thu: <span class="format-money" style="color: #7c3aed;">${formatMoney(revenue)}</span></span>
            <span>Lương NV cố định: <span class="format-money" style="color: var(--primary);">${formatMoney(total)}</span></span>
            <span>Tiền cắt dự kiến: <span class="format-money" style="color: ${profit < 0 ? 'var(--danger)' : 'var(--success)'};">${formatMoney(profit)}</span></span>
        </div>
    `;
}

['unitPrice', 'casualWage', 'mealAllowance'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', calculateLiveWage);
});

// Lắng nghe sự kiện sửa lương ở danh sách mặc định
document.getElementById('employeeList').addEventListener('input', (e) => {
    if (e.target.classList.contains('emp-wage-input')) {
        calculateLiveWage();
    }
    
    if (e.target.classList.contains('emp-id-input')) {
        const allInputs = document.querySelectorAll('.emp-id-input');
        const seen = new Set();
        
        allInputs.forEach(input => {
            input.style.borderColor = '';
            input.style.backgroundColor = '';
            
            const val = input.value.trim();
            if (val) {
                if (seen.has(val)) {
                    input.style.borderColor = 'var(--danger)';
                    input.style.backgroundColor = 'rgba(239, 68, 68, 0.1)';
                } else {
                    seen.add(val);
                }
            }
        });
    }
});
// Tính toán lần đầu
calculateLiveWage();

function generateEmployeeRows() {
    const quantity = parseInt(document.getElementById('quantity').value) || 0;
    const casualCount = parseInt(document.getElementById('casualWorkerCount').value) || 0;
    const targetCount = Math.max(0, quantity - casualCount);
    
    const empList = document.getElementById('employeeList');
    const currentRows = empList.querySelectorAll('.employee-row');
    
    if (currentRows.length < targetCount) {
        // Thêm các dòng còn thiếu
        for (let i = currentRows.length; i < targetCount; i++) {
            const newRow = document.createElement('div');
            newRow.className = 'employee-row';
            newRow.innerHTML = `
                <input type="text" class="emp-id-input" placeholder="ID Nhân viên" list="employeeSuggestions" required>
                <input type="number" class="emp-wage-input" placeholder="Mức lương" required>
            `;
            empList.appendChild(newRow);
        }
    } else if (currentRows.length > targetCount) {
        // Xóa bớt các dòng dư thừa ở cuối
        for (let i = currentRows.length - 1; i >= targetCount; i--) {
            currentRows[i].remove();
        }
    }
    calculateLiveWage();
}

document.getElementById('quantity').addEventListener('input', generateEmployeeRows);
document.getElementById('casualWorkerCount').addEventListener('input', generateEmployeeRows);

// Chạy lần đầu khi load trang
function setDefaultWorkDate() {
    if (!editingScheduleId) {
        // Lấy ngày hôm nay theo múi giờ local
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        document.getElementById('workDate').value = `${yyyy}-${mm}-${dd}`;
    }
}
generateEmployeeRows();
setDefaultWorkDate();

// ==========================================
// 5. HIỂN THỊ CHI TIẾT CA LÀM VIỆC (MODAL)
// ==========================================
window.showScheduleDetails = async function(id) {
    if (!id) return;
    let s = currentSchedules[id];
    if (!s) {
        try {
            const res = await fetch(`${API_BASE}/work-schedules/${id}/summary`);
            if (!res.ok) throw new Error('Không thể tải thông tin ca làm việc #' + id);
            s = await res.json();
            currentSchedules[id] = s;
        } catch (e) {
            alert('Lỗi: ' + e.message);
            return;
        }
    }
    
    document.getElementById('modalScheduleId').innerText = `#${s.id}`;

    const isAdmin = currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN');
    const currentUsername = currentUser ? currentUser.username : '';

    let shiftBadge = `<span class="badge badge-slate">${s.shift || ''}</span>`;
    if (s.shift === 'SÁNG') shiftBadge = `<span class="badge badge-warning">SÁNG</span>`;
    else if (s.shift === 'CHIỀU') shiftBadge = `<span class="badge badge-info">CHIỀU</span>`;
    else if (s.shift === 'TỐI') shiftBadge = `<span class="badge badge-purple">TỐI</span>`;

    const isPaid = s.paymentStatus === 'ĐÃ NHẬN';
    const statusBadge = isPaid 
        ? `<span class="badge badge-success">ĐÃ NHẬN</span>` 
        : `<span class="badge badge-danger">CHƯA NHẬN</span>`;

    let topCardsHtml = '';
    if (isAdmin) {
        topCardsHtml = `
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.25rem;">
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Ngày Làm</div>
                    <div style="font-weight: 700; color: var(--text-primary); font-size: 1rem;">${s.workDate}</div>
                </div>
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Ca Làm & Trạng Thái</div>
                    <div style="display: flex; gap: 0.4rem; align-items: center; margin-top: 0.2rem;">
                        ${shiftBadge} ${statusBadge}
                    </div>
                </div>
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Địa Điểm</div>
                    <div style="font-weight: 600; color: var(--text-primary); font-size: 0.95rem;">${s.locationName || 'Chưa chọn'}</div>
                </div>
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Số NV Đám</div>
                    <div style="font-weight: 700; color: var(--primary); font-size: 1rem;">${s.quantity || 0} người <span style="font-size: 0.75rem; color: var(--text-secondary); font-weight: normal;">(Cố định: ${(s.employees || []).length}, Ngoài: ${s.casualWorkerCount || 0})</span></div>
                </div>

                <div class="metric-card" style="padding: 0.85rem 1rem; border-color: #ddd6fe; background: #faf5ff;">
                    <div class="metric-card-label" style="color: #6b21a8;">Tổng Doanh Thu</div>
                    <div class="metric-card-value format-money" style="color: #7c3aed; font-size: 1.2rem;">${formatMoney(s.thanhTien)}</div>
                </div>
                <div class="metric-card" style="padding: 0.85rem 1rem; border-color: #a7f3d0; background: #f0fdf4;">
                    <div class="metric-card-label" style="color: #065f46;">Tiền Cắt (Lợi Nhuận)</div>
                    <div class="metric-card-value format-money" style="color: var(--success); font-size: 1.2rem;">${formatMoney(s.tienCat)}</div>
                </div>

                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Lương NV Thuê Ngoài</div>
                    <div class="format-money" style="color: #e11d48; font-weight: 700;">${formatMoney(s.casualWage)}</div>
                </div>
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Lương NV Cố Định</div>
                    <div class="format-money" style="color: #4f46e5; font-weight: 700;">${formatMoney(s.luongNhanVien)}</div>
                </div>
                ${s.mealAllowance && s.mealAllowance > 0 ? `
                <div class="metric-card" style="grid-column: 1 / -1; padding: 0.75rem 1rem;">
                    <div class="metric-card-label">Tiền Ăn / Chi Phí Phát Sinh</div>
                    <div class="format-money" style="color: #d97706; font-weight: 700;">${formatMoney(s.mealAllowance)}</div>
                </div>
                ` : ''}
            </div>
        `;
    } else {
        // Tìm lương của chính nhân viên này trong ca
        let myWage = 0;
        if (s.employees) {
            const me = s.employees.find(e => e.employeeId === currentUsername);
            if (me && me.wage) myWage = me.wage;
        }

        topCardsHtml = `
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1.25rem;">
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Ngày Làm</div>
                    <div style="font-weight: 700; color: var(--text-primary); font-size: 1rem;">${s.workDate}</div>
                </div>
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Ca Làm Việc</div>
                    <div style="margin-top: 0.2rem;">${shiftBadge}</div>
                </div>
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Địa Điểm</div>
                    <div style="font-weight: 600; color: var(--text-primary); font-size: 0.95rem;">${s.locationName || 'Chưa chọn'}</div>
                </div>
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Số Lượng NV Đi Ca</div>
                    <div style="font-weight: 700; color: var(--primary); font-size: 1rem;">${s.quantity || 0} người</div>
                </div>
                <div class="metric-card" style="grid-column: 1 / -1; padding: 1rem 1.25rem; border-color: #bfdbfe; background: #eff6ff;">
                    <div class="metric-card-label" style="color: #1e40af;">Tiền Công Của Bạn Trong Ca Này</div>
                    <div class="metric-card-value format-money" style="color: #1d4ed8; font-size: 1.5rem;">${formatMoney(myWage)}</div>
                </div>
            </div>
        `;
    }
    
    let empsHtml = '';
    if (s.employees && s.employees.length > 0) {
        if (isAdmin) {
            empsHtml = `
                <table class="dates-table" style="margin-top: 1rem;">
                    <thead>
                        <tr>
                            <th>ID NV</th>
                            <th>Họ tên (Bấm xem chi tiết)</th>
                            <th class="text-right">Mức lương</th>
                            <th style="width: 75px; text-align: center;">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${s.employees.map(e => `
                            <tr class="clickable-emp-row" onclick="showEmployeeDetailModal('${e.employeeId}', '${s.workDate}')" title="Bấm để xem chi tiết nhân viên ${e.fullName}">
                                <td><span class="clickable-emp-badge">#${e.employeeId}</span></td>
                                <td><span class="clickable-emp-name">${e.fullName}</span></td>
                                <td class="format-money text-right" style="font-weight: 600; color: #4f46e5;">${formatMoney(e.wage)}</td>
                                <td style="text-align: center;" onclick="event.stopPropagation();">
                                    <button type="button" class="action-btn action-btn-primary" style="padding: 2px 8px; font-size: 0.75rem;" onclick="showEmployeeDetailModal('${e.employeeId}', '${s.workDate}')">
                                        Chi tiết
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        } else {
            // Cho nhân viên thường: chỉ xem danh sách đồng nghiệp cùng làm trong ca, KHÔNG hiện lương của người khác
            empsHtml = `
                <table class="dates-table" style="margin-top: 0.75rem;">
                    <thead>
                        <tr>
                            <th>Mã NV</th>
                            <th>Họ và Tên</th>
                            <th>Vai trò</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${s.employees.map(e => {
                            const isMe = e.employeeId === currentUsername;
                            return `
                            <tr style="${isMe ? 'background: #eff6ff;' : ''}">
                                <td><span class="clickable-emp-badge" style="cursor: default;">#${e.employeeId}</span></td>
                                <td style="font-weight: 600; color: var(--text-primary);">${e.fullName} ${isMe ? '<span class="badge badge-info" style="margin-left: 0.4rem;">Bạn</span>' : ''}</td>
                                <td style="color: var(--text-secondary); font-size: 0.85rem;">${isMe ? 'Nhân viên (Bạn)' : 'Đồng nghiệp cùng ca'}</td>
                            </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;
        }
    } else {
        empsHtml = '<p style="color: var(--text-secondary); margin-top: 1rem; font-style: italic;">Không có nhân viên cố định nào làm ca này.</p>';
    }

    const sectionTitle = isAdmin ? 'Danh Sách Nhân Viên Cố Định' : 'Đồng Nghiệp Cùng Làm Ca Này';
    const sectionHint = isAdmin ? '<span style="font-size: 0.8rem; color: var(--primary); font-style: italic;">💡 Bấm tên để xem nhanh hồ sơ</span>' : '';

    document.getElementById('modalContent').innerHTML = `
        ${topCardsHtml}
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-color); padding-bottom: 0.5rem; margin-top: 1.25rem;">
            <h3 style="color: var(--text-primary); margin: 0; font-size: 1.05rem;">${sectionTitle}</h3>
            ${sectionHint}
        </div>
        ${empsHtml}
    `;
    
    document.getElementById('scheduleModal').classList.remove('hidden');
};

window.deleteWorkSchedule = async function(id) {
    if(!confirm('Bạn có chắc chắn muốn xóa ca làm việc #' + id + ' này không?\nThao tác này sẽ xóa mọi dữ liệu và tiền lương liên quan đến ca này!')) {
        return;
    }
    
    try {
        const res = await fetch(`${API_BASE}/work-schedules/${id}`, {
            method: 'DELETE'
        });
        
        if (!res.ok) throw new Error('Không thể xóa ca làm việc');
        
        alert('Đã xóa thành công ca làm việc #' + id);
        
        // Tải lại toàn bộ dữ liệu
        refreshAllData();
    } catch (e) {
        alert('Lỗi: ' + e.message);
    }
};

function populateScheduleFormFromData(s, isDuplicate = false) {
    document.querySelector('.nav-item[data-target="create-page"]').click();

    const cancelBtn = document.getElementById('btnCancelEditSchedule');
    if (cancelBtn) cancelBtn.style.display = 'inline-block';

    if (isDuplicate) {
        editingScheduleId = null;
        document.querySelector('#createScheduleForm button[type="submit"]').innerText = 'Tạo Ca Mới (Từ Bản Sao)';
        document.querySelector('#create-page h2').innerText = 'Tạo Ca Mới (Nhân bản từ #' + s.id + ')';
        setDefaultWorkDate();
        document.getElementById('paymentStatus').value = 'CHƯA NHẬN';
    } else {
        editingScheduleId = s.id;
        document.querySelector('#createScheduleForm button[type="submit"]').innerText = 'Cập Nhật Ca';
        document.querySelector('#create-page h2').innerText = 'Sửa Ca Làm Việc #' + s.id;
        document.getElementById('workDate').value = s.workDate;
        document.getElementById('paymentStatus').value = s.paymentStatus;
    }

    document.getElementById('shift').value = s.shift;

    // Find location ID
    const locSelect = document.getElementById('locationId');
    for (let i = 0; i < locSelect.options.length; i++) {
        if (locSelect.options[i].text === s.locationName) {
            locSelect.selectedIndex = i;
            break;
        }
    }

    document.getElementById('unitPrice').value = s.unitPrice;
    document.getElementById('quantity').value = s.quantity;
    document.getElementById('casualWage').value = s.casualWage || 0;
    if (document.getElementById('mealAllowance')) {
        document.getElementById('mealAllowance').value = s.mealAllowance || 0;
    }
    document.getElementById('casualWorkerCount').value = s.casualWorkerCount || 0;

    generateEmployeeRows();

    // Populate employees
    const rows = document.querySelectorAll('.employee-row');
    if (s.employees) {
        for (let i = 0; i < s.employees.length; i++) {
            if (i < rows.length) {
                rows[i].querySelector('.emp-id-input').value = s.employees[i].employeeId;
                rows[i].querySelector('.emp-wage-input').value = s.employees[i].wage;
            }
        }
    }
    calculateLiveWage();
}

window.editWorkSchedule = function(id) {
    const s = currentSchedules[id];
    if (!s) return;
    populateScheduleFormFromData(s, false);
};

window.duplicateWorkSchedule = function(id) {
    const s = currentSchedules[id];
    if (!s) return;
    populateScheduleFormFromData(s, true);
};

window.resetScheduleForm = function() {
    editingScheduleId = null;
    document.getElementById('createScheduleForm').reset();
    document.querySelector('#createScheduleForm button[type="submit"]').innerText = 'Tạo Ca Mới';
    document.querySelector('#create-page h2').innerText = 'Tạo Ca Làm Việc Mới';
    const cancelBtn = document.getElementById('btnCancelEditSchedule');
    if (cancelBtn) cancelBtn.style.display = 'none';
    generateEmployeeRows();
    setDefaultWorkDate();
    calculateLiveWage();
};

document.getElementById('createScheduleForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const resultBox = document.getElementById('createResult');
    
    // Thu thập danh sách nhân viên
    const employees = [];
    const empIds = new Set();
    let hasDuplicate = false;
    
    document.querySelectorAll('.employee-row').forEach(row => {
        const id = row.querySelector('.emp-id-input').value.trim();
        const wage = row.querySelector('.emp-wage-input').value;
        if (id && wage) {
            if (empIds.has(id)) {
                hasDuplicate = true;
            }
            empIds.add(id);
            employees.push({ employeeId: id, wage: parseFloat(wage) });
        }
    });

    if (hasDuplicate) {
        resultBox.innerHTML = `<p style="color: var(--danger)">Lỗi: Bạn không thể chọn một nhân viên nhiều lần trong cùng một ca!</p>`;
        resultBox.classList.remove('hidden');
        return;
    }

    const payload = {
        workDate: document.getElementById('workDate').value,
        shift: document.getElementById('shift').value,
        locationId: parseInt(document.getElementById('locationId').value),
        unitPrice: parseFloat(document.getElementById('unitPrice').value),
        quantity: parseInt(document.getElementById('quantity').value),
        mealAllowance: parseFloat(document.getElementById('mealAllowance')?.value || 0),
        casualWage: parseFloat(document.getElementById('casualWage')?.value || 0),
        paymentStatus: document.getElementById('paymentStatus').value,
        employees: employees
    };

    try {
        let res;
        if (editingScheduleId) {
            const updatedId = editingScheduleId;
            res = await fetch(`${API_BASE}/work-schedules/${updatedId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) throw new Error('Lỗi khi cập nhật ca làm việc');
            
            resultBox.innerHTML = `
                <div style="text-align: center;">
                    <p style="color: var(--success); font-size: 1.2rem; font-weight: bold; margin-bottom: 0.5rem;">Cập nhật thành công!</p>
                    <p>Đã cập nhật ca làm việc ID: <strong>${updatedId}</strong></p>
                </div>
            `;
            resetScheduleForm();
        } else {
            res = await fetch(`${API_BASE}/work-schedules`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) throw new Error('Lỗi khi tạo ca làm việc');
            const newId = await res.json();
            
            resultBox.innerHTML = `
                <div style="text-align: center;">
                    <p style="color: var(--success); font-size: 1.2rem; font-weight: bold; margin-bottom: 0.5rem;">Thành công!</p>
                    <p>Đã tạo ca làm việc mới với ID: <strong>${newId}</strong></p>
                    <p style="font-size: 0.875rem; color: var(--text-secondary); margin-top: 0.5rem;">Hãy chuyển sang tab "Tổng Kết Ca" để kiểm tra.</p>
                </div>
            `;
            resetScheduleForm();
        }
        
        // Cập nhật lại toàn bộ dữ liệu để load ca mới hoặc ca vừa sửa
        refreshAllData();
        
        resultBox.classList.remove('hidden');
    } catch (error) {
        resultBox.innerHTML = `<p style="color: var(--danger)">${error.message}</p>`;
        resultBox.classList.remove('hidden');
    }
});

// Tự động tải dữ liệu sau khi tất cả sự kiện đã được gán
function autoLoadData() {
    setTimeout(() => {
        const overviewForm = document.getElementById('overviewForm');
        if (overviewForm) overviewForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        
        const empForm = document.getElementById('employeesForm');
        if (empForm) empForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }, 100);
}

let currentUser = null;

async function checkAuthAndLoadData() {
    try {
        const authRes = await fetch(`${API_BASE}/auth/me`);
        if (authRes.ok) {
            currentUser = await authRes.json();
            applyRoleBasedUI(currentUser);
        }
    } catch (e) {
        console.error("Lỗi xác thực:", e);
    }
    refreshAllData();
}

// ==========================================
// ADVANCE REQUESTS LOGIC
// ==========================================
async function loadAdvanceRequests() {
    try {
        const endpoint = currentUser && currentUser.roles.includes('ROLE_ADMIN') ? '' : '/me';
        const res = await fetch(`${API_BASE}/advance-requests${endpoint}`);
        if (!res.ok) throw new Error('Không thể tải yêu cầu ứng lương');
        const requests = await res.json();
        
        const tbody = document.querySelector('#advanceRequestsTable tbody');
        currentAdvanceRequests = {};
        if (requests.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center">Chưa có yêu cầu ứng lương nào.</td></tr>';
            return;
        }

        const isAdmin = currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN');
        const currentUsername = currentUser ? currentUser.username : '';

        tbody.innerHTML = requests.map(req => {
            currentAdvanceRequests[req.id] = req;
            const empName = req.employee ? `<span class="clickable-emp-name" onclick="showEmployeeDetailModal('${req.employee.id}', '${req.requestDate}')">${escapeHtml(req.employee.fullName)} (${escapeHtml(req.employee.id)})</span>` : '';
            const dateStr = req.requestDate ? req.requestDate.split('T')[0] : '';
            
            let statusHtml = '';
            if (req.status === 'PENDING') statusHtml = '<span class="badge badge-warning">Đang xử lý</span>';
            else if (req.status === 'PAID') statusHtml = '<span class="badge badge-success">Đã thanh toán</span>';
            else if (req.status === 'REJECTED') statusHtml = '<span class="badge badge-danger">Đã từ chối</span>';
                
            let actionHtml = '-';
            if (req.status === 'PENDING') {
                if (isAdmin) {
                    const bName = req.employee && req.employee.bankName ? `'${req.employee.bankName}'` : 'null';
                    const bAcc = req.employee && req.employee.bankAccountNumber ? `'${req.employee.bankAccountNumber}'` : 'null';
                    actionHtml = `
                        <div style="display: flex; gap: 0.35rem; justify-content: center; flex-wrap: wrap;">
                            <button class="action-btn action-btn-primary" onclick="payAdvanceRequest(${req.id}, ${bName}, ${bAcc}, ${req.amount}, '${req.employee ? escapeHtml(req.employee.fullName) : ''}')">Thanh toán</button>
                            <button class="action-btn action-btn-warning" onclick="openEditAdvanceRequestModal(${req.id})" title="Sửa yêu cầu">Sửa</button>
                            <button class="action-btn action-btn-danger" onclick="rejectAdvanceRequest(${req.id})">Từ chối</button>
                        </div>
                    `;
                } else if (req.employee && req.employee.id === currentUsername) {
                    actionHtml = `
                        <div style="display: flex; gap: 0.35rem; justify-content: center;">
                            <button type="button" class="action-btn action-btn-warning" onclick="openEditAdvanceRequestModal(${req.id})" title="Sửa yêu cầu ứng lương">Sửa</button>
                            <button type="button" class="action-btn action-btn-danger" onclick="deleteAdvanceRequest(${req.id})" title="Hủy / Xóa yêu cầu ứng lương">Xóa</button>
                        </div>
                    `;
                }
            }

            let balanceHtml = '';
            if (req.status === 'PENDING' && req.currentActualReceived !== null && req.currentActualReceived !== undefined) {
                const isOverdraft = req.amount > req.currentActualReceived;
                balanceHtml = `
                    <div style="font-size: 0.75rem; margin-top: 3px; color: ${isOverdraft ? '#dc2626' : '#059669'}; font-weight: 500;">
                        Số dư: ${formatMoney(req.currentActualReceived)}
                        ${isOverdraft ? '<span class="badge badge-danger" style="margin-left: 4px; font-size: 0.68rem;">⚠️ Vượt số dư</span>' : ''}
                    </div>
                `;
            }

            return `
                <tr>
                    <td style="font-weight: 500;">${dateStr}</td>
                    <td>${empName}</td>
                    <td class="format-money text-right" style="color: var(--danger); font-weight: 600;">
                        <div>${formatMoney(req.amount)}</div>
                        ${balanceHtml}
                    </td>
                    <td>${escapeHtml(req.reason || '')}</td>
                    <td class="text-center">${statusHtml}</td>
                    <td class="text-center">${actionHtml}</td>
                </tr>
            `;
        }).join('');
    } catch (e) {
        console.error(e);
    }
}

let isSubmittingAdvance = false;
document.getElementById('advanceRequestForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmittingAdvance) return;
    
    const amount = document.getElementById('requestAmount').value;
    const reason = document.getElementById('requestReason').value;
    const submitBtn = e.target.querySelector('button[type="submit"]');
    
    isSubmittingAdvance = true;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerText = 'Đang xử lý...';
    }
    
    try {
        const res = await fetch(`${API_BASE}/advance-requests`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ amount: parseFloat(amount), reason })
        });
        if (!res.ok) throw new Error(await res.text());
        alert('Đã gửi yêu cầu ứng lương thành công!');
        document.getElementById('advanceRequestForm').reset();
        loadAdvanceRequests();
    } catch (err) {
        alert('Lỗi: ' + err.message);
    } finally {
        isSubmittingAdvance = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = 'Gửi Yêu Cầu';
        }
    }
});

window.payAdvanceRequest = async function(id, bankId, accountNo, amount, empName) {
    if (window.isZaloBotLoggedIn === false) {
        const proceed = confirm(`⚠️ CẢNH BÁO: Zalo Bot hiện đang ngắt kết nối!\nNhân viên sẽ KHÔNG nhận được tin nhắn xác nhận qua Zalo.\n\nBạn có muốn tiếp tục thanh toán không?`);
        if (!proceed) {
            openZaloModal();
            return;
        }
    }

    if (!bankId || !accountNo) {
        if(!confirm(`Xác nhận đã thanh toán bằng TIỀN MẶT số tiền ${formatMoney(amount)} cho ${empName}?`)) return;
        executePay(id);
    } else {
        const content = `Tam ung luong ${empName}`;
        showQrModal(bankId, accountNo, amount, content, () => {
            executePay(id);
        });
    }
};

async function executePay(id) {
    try {
        const res = await fetch(`${API_BASE}/advance-requests/${id}/pay`, { method: 'PUT' });
        if (!res.ok) throw new Error(await res.text());
        alert('Đã cập nhật trạng thái thanh toán thành công!');
        loadAdvanceRequests();
    } catch (err) {
        alert('Lỗi: ' + err.message);
    }
}

window.rejectAdvanceRequest = async function(id) {
    const reason = prompt('Nhập lý do từ chối (Không bắt buộc):');
    if(reason === null) return; // User cancelled
    
    try {
        const res = await fetch(`${API_BASE}/advance-requests/${id}/reject`, { method: 'PUT' });
        if (!res.ok) throw new Error(await res.text());
        alert('Đã từ chối yêu cầu ứng lương này!');
        loadAdvanceRequests();
    } catch (err) {
        alert('Lỗi: ' + err.message);
    }
};

window.openEditAdvanceRequestModal = function(id) {
    const req = currentAdvanceRequests[id];
    if (!req || req.status !== 'PENDING') return;

    document.getElementById('editAdvReqId').value = req.id;
    document.getElementById('editAdvReqIdDisplay').innerText = `#${req.id}`;
    document.getElementById('editAdvReqAmount').value = req.amount;
    document.getElementById('editAdvReqReason').value = req.reason || '';

    const modal = document.getElementById('editAdvanceRequestModal');
    if (modal) modal.classList.remove('hidden');
};

window.closeEditAdvanceRequestModal = function() {
    const modal = document.getElementById('editAdvanceRequestModal');
    if (modal) modal.classList.add('hidden');
};

const editAdvReqFormEl = document.getElementById('editAdvanceRequestForm');
if (editAdvReqFormEl) {
    editAdvReqFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('editAdvReqId').value;
        const amount = parseFloat(document.getElementById('editAdvReqAmount').value);
        const reason = document.getElementById('editAdvReqReason').value.trim();

        if (!id || isNaN(amount) || amount <= 0 || !reason) {
            alert('Vui lòng nhập đầy đủ số tiền hợp lệ và lý do!');
            return;
        }

        try {
            const res = await fetch(`${API_BASE}/advance-requests/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount, reason })
            });
            if (!res.ok) throw new Error(await res.text());
            alert('✅ Đã cập nhật yêu cầu ứng lương thành công!');
            closeEditAdvanceRequestModal();
            loadAdvanceRequests();
        } catch (err) {
            alert('Lỗi: ' + err.message);
        }
    });
}

window.deleteAdvanceRequest = async function(id) {
    const req = currentAdvanceRequests[id];
    const amountText = req ? formatMoney(req.amount) : '';
    if (!confirm(`Bạn có chắc chắn muốn hủy / xóa yêu cầu ứng lương #${id} (${amountText}) không?`)) {
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/advance-requests/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error(await res.text());
        alert('✅ Đã hủy yêu cầu ứng lương thành công!');
        loadAdvanceRequests();
    } catch (err) {
        alert('Lỗi: ' + err.message);
    }
};

function applyRoleBasedUI(user) {
    if (!user || !user.roles) return;
    
    const isAdmin = user.roles.includes('ROLE_ADMIN');
    
    // Update Sidebar User Profile Display
    const userNameEl = document.getElementById('userNameDisplay');
    const userRoleEl = document.getElementById('userRoleDisplay');
    const userAvatarEl = document.getElementById('userAvatar');
    if (userNameEl) userNameEl.innerText = user.fullName || user.username || 'Tài khoản';
    if (userRoleEl) userRoleEl.innerText = isAdmin ? 'Quản trị viên (Admin)' : 'Nhân viên';
    if (userAvatarEl) {
        const initial = (user.fullName || user.username || 'U').charAt(0).toUpperCase();
        userAvatarEl.innerText = initial;
    }

    if (isAdmin) {
        const menuZalo = document.getElementById('menu-zalo');
        if (menuZalo) menuZalo.style.display = 'flex';
        initZaloBotMonitoring();
    }
    
    if (!isAdmin) {
        // Hide Admin tabs
        if(document.getElementById('menu-overview')) document.getElementById('menu-overview').style.display = 'none';
        if(document.getElementById('menu-employees')) document.getElementById('menu-employees').style.display = 'none';
        if(document.getElementById('menu-schedules')) document.getElementById('menu-schedules').style.display = 'none';
        if(document.getElementById('menu-create')) document.getElementById('menu-create').style.display = 'none';
        
        // Hide Payment Section
        const paySection = document.getElementById('pay-section');
        if (paySection) paySection.style.display = 'none';
        
        // Auto-fill empId in Salary Report and disable it
        const empIdInput = document.getElementById('empId');
        if (empIdInput) {
            empIdInput.value = user.username;
            empIdInput.readOnly = true;
            empIdInput.style.backgroundColor = '#f1f5f9';
            empIdInput.style.cursor = 'not-allowed';
        }
        
        // Switch to Salary Report tab by default since others are hidden
        if(document.getElementById('menu-payroll')) {
            const hash = window.location.hash.replace('#', '');
            if (!hash) switchPage('payroll-page', false);
        }
        
        // Show advance request form for users
        if(document.getElementById('advanceRequestFormContainer')) document.getElementById('advanceRequestFormContainer').style.display = 'block';
    }
    
    // Profile Info
    function renderMyQr(bName, bAcc) {
        if (bName && bAcc) {
            document.getElementById('myBankName').value = bName;
            document.getElementById('myBankAcc').value = bAcc;
            const safeBankId = getStandardBankId(bName);
            document.getElementById('myQrImg').src = `https://img.vietqr.io/image/${safeBankId}-${bAcc.trim()}-compact2.png`;
            document.getElementById('myQrPreview').style.display = 'block';
        }
    }
    
    if (user.phoneNumber && document.getElementById('myPhone')) {
        document.getElementById('myPhone').value = user.phoneNumber;
    }

    if (user.bankName && user.bankAccountNumber) {
        renderMyQr(user.bankName, user.bankAccountNumber);
    }
    
    document.getElementById('profileForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const phoneNumber = document.getElementById('myPhone') ? document.getElementById('myPhone').value.trim() : null;
        const bankName = document.getElementById('myBankName').value.trim();
        const bankAccountNumber = document.getElementById('myBankAcc').value.trim();
        try {
            const res = await fetch(`${API_BASE}/employees/me/bank`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phoneNumber, bankName, bankAccountNumber })
            });
            if (!res.ok) throw new Error('Không thể cập nhật thông tin');
            alert('Cập nhật thông tin cá nhân & ngân hàng thành công!');
            currentUser.phoneNumber = phoneNumber;
            currentUser.bankName = bankName;
            currentUser.bankAccountNumber = bankAccountNumber;
            renderMyQr(bankName, bankAccountNumber);
        } catch (err) {
            alert('Lỗi: ' + err.message);
        }
    });

    // Hiển thị form tự đổi mật khẩu cho nhân viên (ẩn với admin hệ thống)
    const selfPwdSection = document.getElementById('selfChangePasswordSection');
    if (selfPwdSection) {
        selfPwdSection.style.display = (user.username && user.username !== 'admin') ? 'block' : 'none';
    }

    const selfPwdForm = document.getElementById('selfChangePasswordForm');
    if (selfPwdForm && !selfPwdForm.dataset.bound) {
        selfPwdForm.dataset.bound = 'true';
        selfPwdForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const currentPassword = document.getElementById('currentPasswordInput').value;
            const newPassword = document.getElementById('profileNewPasswordInput').value;
            const confirmPassword = document.getElementById('profileConfirmPasswordInput').value;

            if (!newPassword || newPassword.trim().length < 4) {
                alert('Mật khẩu mới phải có ít nhất 4 ký tự!');
                return;
            }
            if (newPassword !== confirmPassword) {
                alert('Xác nhận mật khẩu mới không khớp!');
                return;
            }

            try {
                const res = await fetch(`${API_BASE}/auth/change-password`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ currentPassword, newPassword })
                });
                const resData = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(resData.message || 'Không thể đổi mật khẩu');

                alert('✅ ' + (resData.message || 'Đổi mật khẩu thành công!'));
                selfPwdForm.reset();
            } catch (err) {
                alert('Lỗi: ' + err.message);
            }
        });
    }

    // Check if First Login
    if (user.isFirstLogin === true) {
        document.getElementById('changePasswordModal').style.display = 'flex';
        
        const btnFirstPwd = document.getElementById('btnChangePassword');
        if (btnFirstPwd && !btnFirstPwd.dataset.bound) {
            btnFirstPwd.dataset.bound = 'true';
            btnFirstPwd.addEventListener('click', async () => {
                const newPwd = document.getElementById('newPasswordInput').value;
                if (!newPwd || newPwd.trim().length < 4) {
                    alert('Vui lòng nhập mật khẩu hợp lệ (ít nhất 4 ký tự)');
                    return;
                }
                try {
                    const res = await fetch(`${API_BASE}/auth/change-password`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ newPassword: newPwd })
                    });
                    const resData = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(resData.message || 'Không thể đổi mật khẩu');
                    
                    alert('Đổi mật khẩu thành công! Hệ thống đã ghi nhận.');
                    document.getElementById('changePasswordModal').style.display = 'none';
                } catch (err) {
                    alert('Lỗi: ' + err.message);
                }
            });
        }
    }
}

// ==========================================
// QR CODE LOGIC
// ==========================================
function getStandardBankId(rawBankId) {
    if (!rawBankId) return '';
    let name = rawBankId.trim().toUpperCase().replace(/\s+/g, '').replace(/BANK/g, '');
    const mapper = {
        'VP': 'VPB', 'TECH': 'TCB', 'TECHCOM': 'TCB', 'VIETIN': 'ICB',
        'VIETCOM': 'VCB', 'AGRI': 'VBA', 'LIENVIET': 'LPB', 'TIENPHONG': 'TPB',
        'TP': 'TPB', 'MARITIME': 'MSB', 'MS': 'MSB', 'SACOM': 'STB', 'HD': 'HDB'
    };
    return mapper[name] || name;
}

window.showQrModal = function(bankId, accountNo, amount, content, onConfirm) {
    const modal = document.getElementById('qrModal');
    const contentDiv = document.getElementById('qrContent');
    const confirmBtn = document.getElementById('confirmQrPayBtn');
    
    if (!bankId || !accountNo) {
        contentDiv.innerHTML = `
            <div style="padding: 2rem 0; color: var(--danger);">
                <span style="font-size: 3rem;">⚠️</span>
                <p style="margin-top: 1rem;">Nhân viên này chưa được cập nhật thông tin Ngân hàng!</p>
            </div>
        `;
        confirmBtn.style.display = 'none';
    } else {
        const safeBankId = getStandardBankId(bankId);
        const qrUrl = `https://img.vietqr.io/image/${safeBankId}-${accountNo.trim()}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(content)}`;
        contentDiv.innerHTML = `
            <img src="${qrUrl}" style="width: 100%; max-width: 300px; border-radius: 1rem; border: 2px solid rgba(255,255,255,0.1);">
            <div style="background: rgba(255,255,255,0.05); padding: 1rem; border-radius: 0.5rem; width: 100%; text-align: left;">
                <p style="margin: 0.25rem 0; color: var(--text-secondary); font-size: 0.9rem;">Ngân hàng: <strong style="color: white;">${bankId.toUpperCase()}</strong></p>
                <p style="margin: 0.25rem 0; color: var(--text-secondary); font-size: 0.9rem;">Số TK: <strong style="color: white;">${accountNo}</strong></p>
                <p style="margin: 0.25rem 0; color: var(--text-secondary); font-size: 0.9rem;">Số tiền: <strong style="color: var(--success);">${formatMoney(amount)}</strong></p>
            </div>
        `;
        confirmBtn.style.display = 'block';
        confirmBtn.onclick = () => {
            closeQrModal();
            if(onConfirm) onConfirm();
        };
    }
    modal.classList.remove('hidden');
};

window.closeQrModal = function() {
    document.getElementById('qrModal').classList.add('hidden');
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAuthAndLoadData);
} else {
    checkAuthAndLoadData();
}
// ==========================================
// THIẾT KẾ XÓA MỀM (SOFT DELETE) NHÂN VIÊN
// ==========================================
window.deleteEmployee = async function(id, name) {
    if(!confirm(`Xác nhận đánh dấu nhân viên "${name} (${id})" đã nghỉ việc?\nLưu ý: Dữ liệu ca làm việc cũ vẫn sẽ được bảo lưu.`)) return;
    
    try {
        const res = await fetch(`${API_BASE}/employees/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Không thể xóa nhân viên này. Hãy chắc chắn bạn có quyền Admin.');
        
        // Tải lại NGẦM (load ẩn) danh sách gợi ý cho ô tìm kiếm
        loadEmployees(); 
        
        // Tải lại NGẦM bảng danh sách nhân viên để dòng vừa xóa tự động biến mất
        const empForm = document.getElementById('employeesForm');
        if (empForm) {
            empForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
        
    } catch (err) {
        alert('Lỗi: ' + err.message);
    }
};

// ==========================================
// 6. MODAL XEM CHI TIẾT NHÂN VIÊN (QUICK VIEW)
// ==========================================
let currentModalEmployeeId = null;

window.showEmployeeDetailModal = async function(employeeId, contextDate, optionalYear) {
    if (!employeeId) return;

    const isAdmin = currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN');
    if (!isAdmin && currentUser && employeeId !== currentUser.username) {
        alert('Bạn chỉ có quyền xem bảng lương của chính mình!');
        return;
    }

    currentModalEmployeeId = employeeId;
    
    let month, year;
    if (contextDate && typeof contextDate === 'string' && contextDate.includes('-')) {
        const parts = contextDate.split('-');
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10);
    } else if (contextDate && typeof contextDate === 'number') {
        month = contextDate;
        year = optionalYear ? optionalYear : (parseInt(document.getElementById('overviewYear')?.value, 10) || new Date().getFullYear());
    } else {
        const now = new Date();
        month = now.getMonth() + 1;
        year = now.getFullYear();
    }
    
    document.getElementById('empModalMonth').value = month;
    document.getElementById('empModalYear').value = year;
    document.getElementById('empModalMonthYearDisplay').innerText = `Tháng ${month}/${year}`;
    
    // Show modal and loading skeleton
    const modal = document.getElementById('employeeDetailModal');
    const modalBody = document.getElementById('empModalBody');
    document.getElementById('empModalFullName').innerText = 'Đang tải...';
    document.getElementById('empModalId').innerText = `#${employeeId}`;
    document.getElementById('empModalContact').innerHTML = '';
    
    modalBody.innerHTML = `
        <div style="text-align: center; padding: 3rem 1rem; color: var(--text-secondary);">
            <div style="display: inline-block; width: 32px; height: 32px; border: 3px solid rgba(255,255,255,0.2); border-top-color: #38bdf8; border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 1rem;"></div>
            <p style="font-size: 0.95rem;">Đang tải dữ liệu chi tiết nhân viên #${employeeId}...</p>
        </div>
    `;
    modal.classList.remove('hidden');
    
    await loadEmployeeDetailData(employeeId, month, year);
};

window.reloadEmployeeModalMonth = async function() {
    if (!currentModalEmployeeId) return;
    const month = parseInt(document.getElementById('empModalMonth').value, 10) || (new Date().getMonth() + 1);
    const year = parseInt(document.getElementById('empModalYear').value, 10) || new Date().getFullYear();
    document.getElementById('empModalMonthYearDisplay').innerText = `Tháng ${month}/${year}`;
    await loadEmployeeDetailData(currentModalEmployeeId, month, year);
};

window.closeEmployeeDetailModal = function() {
    const modal = document.getElementById('employeeDetailModal');
    if (modal) modal.classList.add('hidden');
};

async function loadEmployeeDetailData(employeeId, month, year) {
    const modalBody = document.getElementById('empModalBody');
    try {
        const res = await fetch(`${API_BASE}/reports/monthly?employeeId=${encodeURIComponent(employeeId)}&month=${month}&year=${year}`);
        if (!res.ok) throw new Error('Không tìm thấy dữ liệu hoặc có lỗi xảy ra');
        const data = await res.json();
        
        // Cập nhật Header
        const displayName = data.fullName || employeeId;
        document.getElementById('empModalFullName').innerText = displayName;
        document.getElementById('empModalId').innerText = `#${data.employeeId || employeeId}`;
        
        let contactHtml = '';
        if (data.phoneNumber) {
            contactHtml += `<span>📞 SĐT: <strong style="color: var(--text-primary);">${data.phoneNumber}</strong></span>`;
        }
        if (data.bankName || data.bankAccountNumber) {
            contactHtml += `<span>🏦 Ngân hàng: <strong style="color: #38bdf8;">${data.bankName || 'N/A'}</strong> - STK: <strong style="color: var(--text-primary);">${data.bankAccountNumber || 'N/A'}</strong></span>`;
        }
        document.getElementById('empModalContact').innerHTML = contactHtml || '<span style="font-style: italic;">Chưa cập nhật thông tin liên hệ / ngân hàng</span>';
        
        // Hiển thị nút Thao tác Admin nếu có quyền
        const isAdminUser = currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN');
        const adminActionsEl = document.getElementById('empModalAdminActions');
        if (adminActionsEl) {
            adminActionsEl.style.display = isAdminUser ? 'flex' : 'none';
        }
        // Tính tổng số ca đi làm (không tính dòng cộng tiền cắt)
        const totalShifts = (data.workDetails && data.workDetails.length > 0) 
            ? data.workDetails.filter(d => d.shift !== 'TỔNG TIỀN CẮT THÁNG').length 
            : 0;
            
        // Render Work Details Table
        let workDetailsHtml = '';
        if (data.workDetails && data.workDetails.length > 0) {
            workDetailsHtml = `
                <table class="dates-table" style="margin-top: 0.5rem;">
                    <thead>
                        <tr>
                            <th>Ngày làm</th>
                            <th>Ca</th>
                            <th class="text-right">Mức lương</th>
                            <th style="width: 80px; text-align: center;">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.workDetails.map(d => {
                            let shiftBadge = `<span class="badge badge-slate">${d.shift || ''}</span>`;
                            if (d.shift === 'SÁNG') shiftBadge = `<span class="badge badge-warning">SÁNG</span>`;
                            else if (d.shift === 'CHIỀU') shiftBadge = `<span class="badge badge-info">CHIỀU</span>`;
                            else if (d.shift === 'TỐI') shiftBadge = `<span class="badge badge-purple">TỐI</span>`;
                            else if (d.shift === 'TỔNG TIỀN CẮT THÁNG') shiftBadge = `<span class="badge badge-emerald">TIỀN CẮT</span>`;

                            const clickAttr = d.scheduleId ? `class="clickable-emp-row" onclick="showScheduleDetails(${d.scheduleId})" style="cursor: pointer;" title="Bấm để xem chi tiết ca làm việc #${d.scheduleId}"` : '';
                            const actionTd = d.scheduleId ? `
                                <td style="text-align: center;" onclick="event.stopPropagation();">
                                    <button type="button" class="action-btn action-btn-primary" onclick="showScheduleDetails(${d.scheduleId})" title="Xem ca">Xem Ca</button>
                                </td>
                            ` : '<td style="text-align: center; color: var(--text-muted);">-</td>';
                            return `
                                <tr ${clickAttr}>
                                    <td style="font-weight: 600; color: var(--text-primary);">${d.workDate}</td>
                                    <td>${shiftBadge}</td>
                                    <td class="format-money text-right" style="font-weight: 600; color: #4f46e5;">${formatMoney(d.wage)}</td>
                                    ${actionTd}
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;
        } else {
            workDetailsHtml = '<p style="color: var(--text-secondary); font-size: 0.875rem; font-style: italic; padding: 0.75rem 0;">Không có ca làm việc nào trong tháng này.</p>';
        }

        // Render Advances Table
        let advancesHtml = '';
        if (data.advanceDetails && data.advanceDetails.length > 0) {
            const isAdmin = currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN');
            data.advanceDetails.forEach(a => {
                currentAdvanceDetails[a.id] = a;
            });
            advancesHtml = `
                <table class="dates-table" style="margin-top: 0.5rem;">
                    <thead>
                        <tr>
                            <th>Mã</th>
                            <th>Ngày thanh toán</th>
                            <th class="text-right">Số tiền</th>
                            <th>Ghi chú</th>
                            ${isAdmin ? '<th style="width: 60px; text-align: center;">Sửa</th>' : ''}
                        </tr>
                    </thead>
                    <tbody>
                        ${data.advanceDetails.map(a => {
                            const actionTd = isAdmin ? `
                                <td style="text-align: center;">
                                    <button type="button" class="action-btn action-btn-warning" onclick="openEditAdvanceModal(${a.id})" title="Chỉnh sửa">Sửa</button>
                                </td>
                            ` : '';
                            return `
                                <tr>
                                    <td>#${a.id}</td>
                                    <td style="font-weight: 600; color: var(--text-primary);">${a.advanceDate}</td>
                                    <td class="format-money text-right" style="color: var(--danger); font-weight: bold;">${formatMoney(a.amount)}</td>
                                    <td style="font-size: 0.85rem">${a.notes || ''}</td>
                                    ${actionTd}
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;
        } else {
            advancesHtml = '<p style="color: var(--text-secondary); font-size: 0.875rem; font-style: italic; padding: 0.75rem 0;">Chưa có khoản tạm ứng nào trong tháng này.</p>';
        }

        // QR Button if bank info available
        let qrButtonHtml = '';
        if (data.bankName && data.bankAccountNumber && data.actualReceived > 0) {
            const qrContent = `Luong T${month}/${year} ${data.employeeId || employeeId}`;
            qrButtonHtml = `
                <button type="button" class="btn-primary" style="background: var(--success); font-size: 0.85rem; padding: 6px 14px; display: inline-flex; align-items: center; gap: 0.35rem;" onclick="showQrModal('${data.bankName}', '${data.bankAccountNumber}', ${data.actualReceived}, '${qrContent}')">
                    <span>📱</span> Quét QR Chuyển Lương
                </button>
            `;
        }

        modalBody.innerHTML = `
            <!-- Grid 4 thẻ thống kê -->
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 0.75rem; margin-bottom: 1.25rem;">
                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Tổng ca đi làm</div>
                    <div style="font-size: 1.35rem; font-weight: bold; color: var(--text-primary); margin-top: 0.25rem;">${totalShifts} <span style="font-size: 0.85rem; font-weight: normal; color: var(--text-secondary);">ca</span></div>
                </div>

                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Tổng tiền lương</div>
                    <div class="format-money" style="font-size: 1.2rem; font-weight: bold; color: #4f46e5; margin-top: 0.25rem;">${formatMoney(data.totalWage)}</div>
                </div>

                <div class="metric-card" style="padding: 0.85rem 1rem;">
                    <div class="metric-card-label">Đã tạm ứng</div>
                    <div class="format-money" style="font-size: 1.2rem; font-weight: bold; color: var(--danger); margin-top: 0.25rem;">${formatMoney(data.totalAdvance)}</div>
                </div>

                <div class="metric-card" style="padding: 0.85rem 1rem; border-color: #a7f3d0; background: #f0fdf4;">
                    <div class="metric-card-label" style="color: #065f46;">Thực nhận còn lại</div>
                    <div class="format-money" style="font-size: 1.25rem; font-weight: bold; color: ${data.actualReceived < 0 ? 'var(--danger)' : 'var(--success)'}; margin-top: 0.25rem;">${formatMoney(data.actualReceived)}</div>
                </div>
            </div>

            <!-- Danh sách ca làm việc -->
            <div style="margin-bottom: 1.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-color); padding-bottom: 0.5rem;">
                    <h3 style="font-size: 1rem; color: var(--text-primary); margin: 0;">📅 Danh Sách Ca Làm Việc Trong Tháng</h3>
                    <span style="font-size: 0.8rem; color: var(--text-secondary);">${totalShifts} ca</span>
                </div>
                ${workDetailsHtml}
            </div>

            <!-- Lịch sử ứng lương -->
            <div style="margin-bottom: 1.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-color); padding-bottom: 0.5rem;">
                    <h3 style="font-size: 1rem; color: var(--text-primary); margin: 0;">💸 Lịch Sử Tạm Ứng / Thanh Toán</h3>
                    <span style="font-size: 0.8rem; color: var(--text-secondary);">${(data.advanceDetails || []).length} phiếu</span>
                </div>
                ${advancesHtml}
            </div>

            <!-- Bottom Actions -->
            <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 1rem; border-top: 1px solid var(--border-color); flex-wrap: wrap; gap: 0.75rem;">
                <div>
                    ${qrButtonHtml}
                </div>
                <div style="display: flex; gap: 0.5rem;">
                    <button type="button" class="btn-secondary" onclick="closeEmployeeDetailModal()">Đóng</button>
                    <button type="button" class="btn-primary" onclick="
                        closeEmployeeDetailModal();
                        switchPage('payroll-page');
                        document.getElementById('empId').value = '${data.employeeId || employeeId}';
                        document.getElementById('month').value = ${month};
                        document.getElementById('year').value = ${year};
                        document.getElementById('payrollForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
                    ">Xem Bảng Lương Đầy Đủ →</button>
                </div>
            </div>
        `;
    } catch (e) {
        modalBody.innerHTML = `
            <div style="text-align: center; padding: 2rem; color: var(--danger);">
                <p style="font-weight: bold; margin-bottom: 0.5rem;">⚠️ Lỗi khi tải dữ liệu:</p>
                <p style="color: var(--text-secondary);">${e.message}</p>
                <button type="button" class="btn-secondary" style="margin-top: 1rem;" onclick="closeEmployeeDetailModal()">Đóng</button>
            </div>
        `;
    }
}

// ==========================================
// 7. QUẢN LÝ NHÂN SỰ NÂNG CAO (SỬA & RESET MẬT KHẨU)
// ==========================================
let currentEditingEmpId = null;

window.openEditEmployeeModal = async function(empId) {
    if (!currentUser || !currentUser.roles || !currentUser.roles.includes('ROLE_ADMIN')) {
        alert('Chỉ Quản trị viên mới có quyền chỉnh sửa nhân viên!');
        return;
    }
    
    currentEditingEmpId = empId;
    document.getElementById('editEmpId').value = empId;
    document.getElementById('editEmpIdBadge').innerText = `#${empId}`;
    
    // Clear inputs while fetching
    document.getElementById('editEmpFullName').value = 'Đang tải...';
    document.getElementById('editEmpPhone').value = '';
    document.getElementById('editEmpBankName').value = '';
    document.getElementById('editEmpBankAcc').value = '';
    document.getElementById('editEmpIsActive').value = 'true';
    const qrDiv = document.getElementById('editEmpQrPreview');
    if (qrDiv) qrDiv.style.display = 'none';

    const modal = document.getElementById('editEmployeeModal');
    if (modal) modal.classList.remove('hidden');

    try {
        const res = await fetch(`${API_BASE}/employees/${encodeURIComponent(empId)}`);
        if (!res.ok) throw new Error('Không thể tải thông tin nhân viên');
        const emp = await res.json();

        document.getElementById('editEmpFullName').value = emp.fullName || '';
        document.getElementById('editEmpPhone').value = emp.phoneNumber || '';
        document.getElementById('editEmpBankName').value = emp.bankName || '';
        document.getElementById('editEmpBankAcc').value = emp.bankAccountNumber || '';
        document.getElementById('editEmpIsActive').value = emp.isActive !== false ? 'true' : 'false';

        updateEditEmpQrPreview();
    } catch (err) {
        alert('Lỗi tải thông tin: ' + err.message);
        closeEditEmployeeModal();
    }
};

window.closeEditEmployeeModal = function() {
    const modal = document.getElementById('editEmployeeModal');
    if (modal) modal.classList.add('hidden');
    currentEditingEmpId = null;
};

function updateEditEmpQrPreview() {
    const bankName = document.getElementById('editEmpBankName')?.value?.trim();
    const bankAcc = document.getElementById('editEmpBankAcc')?.value?.trim();
    const qrDiv = document.getElementById('editEmpQrPreview');
    const qrImg = document.getElementById('editEmpQrImg');

    if (bankName && bankAcc && qrDiv && qrImg) {
        const safeBankId = getStandardBankId(bankName);
        qrImg.src = `https://img.vietqr.io/image/${safeBankId}-${bankAcc}-compact2.png`;
        qrDiv.style.display = 'block';
    } else if (qrDiv) {
        qrDiv.style.display = 'none';
    }
}

document.getElementById('editEmpBankName')?.addEventListener('input', updateEditEmpQrPreview);
document.getElementById('editEmpBankAcc')?.addEventListener('input', updateEditEmpQrPreview);

window.openEditEmployeeModalFromQuickView = function() {
    if (!currentModalEmployeeId) return;
    openEditEmployeeModal(currentModalEmployeeId);
};

window.triggerResetPasswordFromQuickView = function() {
    if (!currentModalEmployeeId) return;
    const name = document.getElementById('empModalFullName')?.innerText || currentModalEmployeeId;
    confirmResetPassword(currentModalEmployeeId, name);
};

window.triggerResetPasswordFromEditModal = function() {
    const empId = document.getElementById('editEmpId')?.value;
    const empName = document.getElementById('editEmpFullName')?.value || empId;
    if (empId) {
        confirmResetPassword(empId, empName);
    }
};

window.confirmResetPassword = async function(empId, empName) {
    if (!currentUser || !currentUser.roles || !currentUser.roles.includes('ROLE_ADMIN')) {
        alert('Chỉ Quản trị viên mới có quyền đặt lại mật khẩu!');
        return;
    }

    if (empId === 'admin') {
        alert('Không thể đặt lại mật khẩu của tài khoản Admin hệ thống!');
        return;
    }

    const confirmMsg = `XÁC NHẬN ĐẶT LẠI MẬT KHẨU:\n\nBạn có chắc chắn muốn đặt lại mật khẩu của nhân viên "${empName} (#${empId})" về mặc định "123456"?\n\nNhân viên sẽ được yêu cầu đổi mật khẩu mới ở lần đăng nhập tiếp theo.`;
    if (!confirm(confirmMsg)) return;

    try {
        const res = await fetch(`${API_BASE}/employees/${encodeURIComponent(empId)}/reset-password`, {
            method: 'POST'
        });
        if (!res.ok) {
            const errText = await res.text();
            throw new Error(errText || 'Lỗi khi đặt lại mật khẩu');
        }
        const data = await res.json();
        alert(`✅ ${data.message || 'Đặt lại mật khẩu thành công!'}`);
    } catch (err) {
        alert('Lỗi: ' + err.message);
    }
};

const editEmpForm = document.getElementById('editEmployeeForm');
if (editEmpForm) {
    editEmpForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const empId = document.getElementById('editEmpId').value;
        const fullName = document.getElementById('editEmpFullName').value.trim();
        const phoneNumber = document.getElementById('editEmpPhone').value.trim();
        const bankName = document.getElementById('editEmpBankName').value.trim();
        const bankAccountNumber = document.getElementById('editEmpBankAcc').value.trim();
        const isActive = document.getElementById('editEmpIsActive').value === 'true';

        if (!fullName) {
            alert('Vui lòng nhập họ và tên nhân viên!');
            return;
        }

        const payload = {
            id: empId,
            fullName,
            phoneNumber,
            bankName,
            bankAccountNumber,
            isActive
        };

        const submitBtn = editEmpForm.querySelector('button[type="submit"]');
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerText = 'Đang lưu...';
        }

        try {
            const res = await fetch(`${API_BASE}/employees/${encodeURIComponent(empId)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                const errText = await res.text();
                throw new Error(errText || 'Lỗi khi cập nhật thông tin nhân viên');
            }

            alert(`✅ Cập nhật thông tin nhân viên "${fullName} (#${empId})" thành công!`);
            closeEditEmployeeModal();

            // Tải lại ngầm gợi ý nhân viên & danh sách nhân viên
            loadEmployees();
            const empForm = document.getElementById('employeesForm');
            if (empForm) {
                empForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
            }
            // Nếu modal chi tiết của nhân viên này đang mở, reload lại
            if (currentModalEmployeeId === empId) {
                const m = parseInt(document.getElementById('empModalMonth')?.value, 10);
                const y = parseInt(document.getElementById('empModalYear')?.value, 10);
                if (m && y) loadEmployeeDetailData(empId, m, y);
            }
        } catch (err) {
            alert('Lỗi: ' + err.message);
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerText = 'Lưu Thay Đổi';
            }
        }
    });
}

// ==========================================
// ZALO BOT MANAGEMENT & QR SCANNING
// ==========================================
let zaloPollTimer = null;
let isZaloModalOpen = false;
window.isZaloBotLoggedIn = null;

async function checkZaloBotStatus(forceShowLoading = false) {
    const loadingState = document.getElementById('zaloLoadingState');
    const offlineState = document.getElementById('zaloOfflineState');
    const connectedState = document.getElementById('zaloConnectedState');
    const qrScanState = document.getElementById('zaloQrScanState');
    const navBadge = document.getElementById('zaloNavBadge');
    const alertBanner = document.getElementById('zaloAlertBanner');

    if (forceShowLoading && loadingState) {
        loadingState.style.display = 'block';
        if (offlineState) offlineState.style.display = 'none';
        if (connectedState) connectedState.style.display = 'none';
        if (qrScanState) qrScanState.style.display = 'none';
    }

    try {
        const res = await fetch(`${API_BASE}/zalo/status`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        window.isZaloBotLoggedIn = !!data.loggedIn;

        // 1. Cập nhật Badge trên Menu Sidebar
        if (navBadge) {
            if (!data.serviceOnline) {
                navBadge.textContent = 'Mất kết nối';
                navBadge.style.background = '#ef4444';
            } else if (data.loggedIn) {
                navBadge.textContent = 'Đang bật';
                navBadge.style.background = '#22c55e';
            } else {
                navBadge.textContent = 'Quét QR';
                navBadge.style.background = '#f59e0b';
            }
        }

        // 2. Cập nhật Banner cảnh báo trên trang
        if (alertBanner && currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN')) {
            if (!data.loggedIn) {
                alertBanner.style.display = 'flex';
                const titleEl = document.getElementById('zaloAlertTitle');
                const descEl = document.getElementById('zaloAlertDesc');
                if (!data.serviceOnline) {
                    if (titleEl) titleEl.textContent = 'Zalo Gateway chưa hoạt động!';
                    if (descEl) descEl.textContent = 'Tiến trình Zalo chưa được bật. Vui lòng bấm để kết nối lại.';
                } else {
                    if (titleEl) titleEl.textContent = 'Zalo Bot đang ngắt kết nối / hết hạn!';
                    if (descEl) descEl.textContent = 'Thông báo lương và tạm ứng tự động sẽ không thể gửi cho nhân viên. Hãy quét lại mã QR!';
                }
            } else {
                alertBanner.style.display = 'none';
            }
        }

        // 3. Nếu Modal đang mở, cập nhật giao diện Modal
        if (isZaloModalOpen) {
            if (loadingState) loadingState.style.display = 'none';

            if (!data.serviceOnline) {
                if (offlineState) offlineState.style.display = 'block';
                if (connectedState) connectedState.style.display = 'none';
                if (qrScanState) qrScanState.style.display = 'none';
            } else if (data.loggedIn) {
                if (offlineState) offlineState.style.display = 'none';
                if (connectedState) connectedState.style.display = 'block';
                if (qrScanState) qrScanState.style.display = 'none';

                const nameEl = document.getElementById('zaloBotAccountName');
                const idEl = document.getElementById('zaloBotAccountId');
                if (nameEl) nameEl.textContent = (data.account && data.account.name) ? data.account.name : 'Phúc Quân HR';
                if (idEl) idEl.textContent = (data.account && data.account.userId) ? `UID: ${data.account.userId}` : '';
            } else {
                // Đang chờ quét mã QR
                if (offlineState) offlineState.style.display = 'none';
                if (connectedState) connectedState.style.display = 'none';
                if (qrScanState) qrScanState.style.display = 'block';

                const qrImg = document.getElementById('zaloQrCodeImage');
                const qrSkeleton = document.getElementById('zaloQrSkeleton');

                if (data.qrImage) {
                    if (qrImg) {
                        qrImg.src = data.qrImage;
                        qrImg.style.display = 'block';
                    }
                    if (qrSkeleton) qrSkeleton.style.display = 'none';
                } else {
                    if (qrImg) qrImg.style.display = 'none';
                    if (qrSkeleton) qrSkeleton.style.display = 'flex';
                }
            }
        }
    } catch (e) {
        console.warn('Không thể kiểm tra trạng thái Zalo Bot:', e.message);
        window.isZaloBotLoggedIn = false;
        if (navBadge) {
            navBadge.textContent = 'Mất kết nối';
            navBadge.style.background = '#ef4444';
        }
        if (alertBanner && currentUser && currentUser.roles && currentUser.roles.includes('ROLE_ADMIN')) {
            alertBanner.style.display = 'flex';
        }
        if (isZaloModalOpen) {
            if (loadingState) loadingState.style.display = 'none';
            if (offlineState) offlineState.style.display = 'block';
            if (connectedState) connectedState.style.display = 'none';
            if (qrScanState) qrScanState.style.display = 'none';
        }
    }
}

window.openZaloModal = function() {
    isZaloModalOpen = true;
    const modal = document.getElementById('zaloModal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
    checkZaloBotStatus(true);

    // Bật polling nhanh mỗi 2s khi modal đang mở để nhận QR hoặc tự chuyển khi quét xong
    if (zaloPollTimer) clearInterval(zaloPollTimer);
    zaloPollTimer = setInterval(() => {
        if (isZaloModalOpen) checkZaloBotStatus(false);
    }, 2000);
};

window.closeZaloModal = function() {
    isZaloModalOpen = false;
    const modal = document.getElementById('zaloModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
    // Giảm tần suất polling xuống còn 30s khi đóng modal
    if (zaloPollTimer) clearInterval(zaloPollTimer);
    zaloPollTimer = setInterval(() => {
        checkZaloBotStatus(false);
    }, 30000);
};

window.logoutZaloBot = async function() {
    if (!confirm('Bạn có chắc chắn muốn đăng xuất tài khoản Zalo Bot hiện tại? Bạn sẽ cần quét lại mã QR để bot hoạt động lại.')) {
        return;
    }
    const loadingState = document.getElementById('zaloLoadingState');
    const connectedState = document.getElementById('zaloConnectedState');
    if (loadingState) loadingState.style.display = 'block';
    if (connectedState) connectedState.style.display = 'none';

    try {
        const res = await fetch(`${API_BASE}/zalo/logout`, { method: 'POST' });
        if (!res.ok) throw new Error('Không thể đăng xuất');
        setTimeout(() => {
            checkZaloBotStatus(true);
        }, 800);
    } catch (err) {
        alert('Lỗi khi đăng xuất: ' + err.message);
        checkZaloBotStatus(false);
    }
};

window.refreshZaloQR = async function() {
    const qrImg = document.getElementById('zaloQrCodeImage');
    const qrSkeleton = document.getElementById('zaloQrSkeleton');
    if (qrImg) qrImg.style.display = 'none';
    if (qrSkeleton) qrSkeleton.style.display = 'flex';

    try {
        await fetch(`${API_BASE}/zalo/refresh-qr`, { method: 'POST' });
        setTimeout(() => {
            checkZaloBotStatus(false);
        }, 1000);
    } catch (err) {
        console.warn('Lỗi khi làm mới QR:', err);
    }
};

function initZaloBotMonitoring() {
    checkZaloBotStatus(false);
    if (!zaloPollTimer) {
        zaloPollTimer = setInterval(() => {
            checkZaloBotStatus(false);
        }, 30000);
    }
}

window.checkZaloBotStatus = checkZaloBotStatus;
window.loadZaloStatus = checkZaloBotStatus;


