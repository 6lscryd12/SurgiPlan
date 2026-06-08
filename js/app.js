// Mock Data
const doctors = [
    { id: 'd1', name: 'Dr. Roberto Sánchez', spec: 'Cirugía General', color: '#3b82f6' },
    { id: 'd2', name: 'Dra. María González', spec: 'Traumatología', color: '#8b5cf6' },
    { id: 'd3', name: 'Dr. Carlos Vega', spec: 'Neurocirugía', color: '#10b981' },
    { id: 'd4', name: 'Dra. Ana López', spec: 'Cardiología', color: '#f59e0b' },
    { id: 'd5', name: 'Dr. Luis Torres', spec: 'Urología', color: '#ef4444' },
    { id: 'd6', name: 'Dra. Elena Ruiz', spec: 'Ginecología', color: '#ec4899' },
];

// Availability format: { doctorId: { "YYYY-MM-DD": ["AM", "PM"] } }
// Simulating availability
const availability = {
    'd1': { '2026-05-19': ['AM'], '2026-05-20': ['AM', 'PM'], '2026-05-21': ['PM'] },
    'd2': { '2026-05-19': ['PM'], '2026-05-21': ['AM', 'PM'], '2026-05-22': ['AM'] },
    'd3': { '2026-05-20': ['AM'], '2026-05-23': ['AM', 'PM'] },
    'd4': { '2026-05-19': ['AM', 'PM'], '2026-05-22': ['PM'] },
    'd5': { '2026-05-20': ['PM'], '2026-05-23': ['AM'] },
    'd6': { '2026-05-21': ['AM'], '2026-05-22': ['AM', 'PM'] }
};

// State
let currentDate = new Date('2026-05-19T00:00:00'); // Base date for demo
const FREEZE_DAYS = 0; // Cambiado a 0 para pruebas (desbloqueado)
const pavilions = [
    { id: 'p1', name: 'Pabellón 1', status: 'Operativo' },
    { id: 'p2', name: 'Pabellón 2', status: 'Operativo' },
    { id: 'p3', name: 'Pabellón 3', status: 'Operativo' },
    { id: 'p4', name: 'Pabellón 4', status: 'Operativo' },
    // { id: 'p5', name: 'Pabellón 5', status: 'En preparación' } // Scalability demo
];

// schedule: { date: { pavilionId: { AM: doctorId, PM: doctorId } } }
let schedule = {
    '2026-05-19': {
        'p1': { AM: 'd1', PM: null },
        'p2': { AM: null, PM: 'd2' }
    }
};

let currentAssignData = null; // { date, pavilionId, blockTime }
let notificationsList = [];
let unreadNotifCount = 0;
let highlightDoctorId = null;

// DOM Elements
const boardBody = document.getElementById('boardBody');
const doctorsList = document.getElementById('doctorsList');
const alertArea = document.getElementById('alertArea');
const modal = document.getElementById('assignmentModal');
const modalDoctorSelect = document.getElementById('modalDoctorSelect');

// Init
document.addEventListener('DOMContentLoaded', () => {
    renderDoctorsList();
    renderBoard();
    renderExtendedCalendar();
    setupEventListeners();
});

function formatDate(date) {
    return date.toISOString().split('T')[0];
}

function addDays(date, days) {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

function checkIsLocked(dateStr) {
    const targetDate = new Date(dateStr + 'T00:00:00');
    const today = new Date('2026-05-19T00:00:00'); // Current simulated date
    const diffTime = targetDate - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    // Locked if past or within 14 days
    return diffDays <= FREEZE_DAYS;
}

function renderDoctorsList() {
    doctorsList.innerHTML = '';
    doctors.forEach(doc => {
        const initials = doc.name.split(' ').map(n => n[0]).join('').substring(0, 2);

        const card = document.createElement('div');
        card.className = 'doctor-card';
        card.draggable = true;
        card.dataset.id = doc.id;

        card.innerHTML = `
            <div class="doc-avatar" style="background-color: ${doc.color}20; color: ${doc.color}; border: 1px solid ${doc.color}40;">
                ${initials}
            </div>
            <div class="doc-info">
                <div class="doc-name">${doc.name}</div>
                <div class="doc-spec">${doc.spec}</div>
            </div>
            <span class="material-icons-outlined" style="color: var(--text-secondary); font-size: 16px;">drag_indicator</span>
        `;

        card.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', doc.id);
        });

        doctorsList.appendChild(card);

        // Add to modal select
        const option = document.createElement('option');
        option.value = doc.id;
        option.textContent = doc.name + ' - ' + doc.spec;
        modalDoctorSelect.appendChild(option);

        // Add to Full Doctors List View
        const fullCard = document.createElement('div');
        fullCard.className = 'stat-card';
        fullCard.innerHTML = `
            <div style="display: flex; align-items: center; gap: 16px;">
                <div class="doc-avatar" style="background-color: ${doc.color}20; color: ${doc.color}; border: 1px solid ${doc.color}40; margin: 0; width: 48px; height: 48px; font-size: 16px;">
                    ${initials}
                </div>
                <div>
                    <div style="font-weight: 600; font-size: 16px;">${doc.name}</div>
                    <div style="color: var(--text-secondary); font-size: 14px;">${doc.spec}</div>
                </div>
            </div>
            <div style="margin-top: 16px; display: flex; gap: 8px;">
                <button class="btn-secondary btn-eliminar" style="flex: 1; padding: 6px; color: var(--danger); border-color: var(--danger);">Eliminar</button>
                <button class="btn-secondary btn-horarios" data-id="${doc.id}" style="flex: 1; padding: 6px;">Horarios</button>
            </div>
        `;
        const fullList = document.getElementById('fullDoctorsList');
        if (fullList) {
            fullList.appendChild(fullCard);
            
            // Event Listener for Eliminar
            const eliminarBtn = fullCard.querySelector('.btn-eliminar');
            eliminarBtn.addEventListener('click', () => {
                const docIndex = doctors.findIndex(d => d.id === doc.id);
                if (docIndex > -1) {
                    const docName = doctors[docIndex].name;
                    doctors.splice(docIndex, 1);
                    
                    // Remove from schedule
                    for (const date in schedule) {
                        for (const pav in schedule[date]) {
                            ['AM', 'PM'].forEach(time => {
                                if (schedule[date][pav][time] === doc.id) {
                                    schedule[date][pav][time] = null;
                                }
                            });
                        }
                    }
                    
                    // Re-render
                    document.getElementById('modalDoctorSelect').innerHTML = '<option value="">-- Seleccione --</option>';
                    if (document.getElementById('fullDoctorsList')) document.getElementById('fullDoctorsList').innerHTML = '';
                    renderDoctorsList();
                    renderBoard();
                    
                    showAlert(`Médico eliminado: ${docName}`, 'success');
                }
            });
            
            // Event Listener for Horarios
            const horariosBtn = fullCard.querySelector('.btn-horarios');
            horariosBtn.addEventListener('click', () => {
                highlightDoctorId = doc.id;
                
                // Switch to Dashboard View
                document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
                const dashboardNav = document.querySelector('.nav-item[data-target="view-dashboard"]');
                if (dashboardNav) dashboardNav.classList.add('active');
                
                document.querySelectorAll('.view-section').forEach(section => section.classList.remove('active'));
                document.getElementById('view-dashboard').classList.add('active');
                
                renderBoard();
                showAlert(`Viendo horarios para: ${doc.name}`, 'success');
                
                // Remove highlight after 5 seconds
                setTimeout(() => {
                    if (highlightDoctorId === doc.id) {
                        highlightDoctorId = null;
                        renderBoard();
                    }
                }, 5000);
            });
        }
    });
}

function renderBoard() {
    boardBody.innerHTML = '';
    const headerContainer = document.getElementById('boardHeader');
    if (headerContainer) {
        headerContainer.innerHTML = '<div class="corner-cell">Pabellones</div>';
    }

    const weekDates = [];
    const options = { weekday: 'long' };
    const monthOptions = { day: 'numeric', month: 'short' };
    
    for (let i = 0; i < 14; i++) {
        const d = addDays(currentDate, i);
        weekDates.push(formatDate(d));
        
        if (headerContainer) {
            const dayName = d.toLocaleDateString('es-ES', options);
            const dateStr = d.toLocaleDateString('es-ES', monthOptions);
            const capitalizedDay = dayName.charAt(0).toUpperCase() + dayName.slice(1);
            
            headerContainer.innerHTML += `<div class="day-header">${capitalizedDay} <span class="date-sub">${dateStr}</span></div>`;
        }
    }

    pavilions.forEach(pav => {
        const row = document.createElement('div');
        row.className = 'pavilion-row';

        // Pavilion Label
        row.innerHTML = `
            <div class="pavilion-label">
                ${pav.name}
                <div class="pav-status">${pav.status}</div>
            </div>
        `;

        // Days
        weekDates.forEach(dateStr => {
            const dayCell = document.createElement('div');
            dayCell.className = 'day-cell';

            ['AM', 'PM'].forEach(time => {
                const isLocked = checkIsLocked(dateStr);
                const assignedDocId = schedule[dateStr]?.[pav.id]?.[time];
                const doc = assignedDocId ? doctors.find(d => d.id === assignedDocId) : null;

                const block = document.createElement('div');
                block.className = `block ${doc ? 'assigned' : 'empty'} ${isLocked ? 'locked' : ''}`;
                
                // Highlight logic
                if (doc && doc.id === highlightDoctorId) {
                    block.classList.add('highlight-pulse');
                }
                
                if (doc) {
                    block.style.borderLeft = `4px solid ${doc.color}`;
                }

                block.innerHTML = `
                    <div class="block-time">${time} Block</div>
                    <div class="block-content" ${doc ? `style="color: ${doc.color}"` : ''}>
                        ${doc ? doc.name : 'Disponible'}
                    </div>
                    ${isLocked ? '<span class="material-icons-outlined lock-icon" title="Periodo Congelado">lock</span>' : ''}
                `;

                // Events
                if (!isLocked) {
                    block.addEventListener('click', () => openAssignModal(dateStr, pav.id, time, assignedDocId));

                    block.addEventListener('dragover', (e) => {
                        e.preventDefault();
                        block.style.borderColor = 'var(--primary-color)';
                    });

                    block.addEventListener('dragleave', () => {
                        block.style.borderColor = '';
                    });

                    block.addEventListener('drop', (e) => {
                        e.preventDefault();
                        block.style.borderColor = '';
                        const docId = e.dataTransfer.getData('text/plain');
                        assignDoctor(dateStr, pav.id, time, docId);
                    });
                }

                dayCell.appendChild(block);
            });

            row.appendChild(dayCell);
        });

        boardBody.appendChild(row);
    });
}

function openAssignModal(date, pavilionId, time, currentDocId) {
    currentAssignData = { date, pavilionId, time };
    const pavName = pavilions.find(p => p.id === pavilionId).name;

    document.getElementById('modalDetails').innerHTML = `
        <strong>${pavName}</strong> - ${date} (${time})
    `;

    modalDoctorSelect.value = currentDocId || '';
    modal.classList.add('active');
}

function closeAssignModal() {
    modal.classList.remove('active');
    currentAssignData = null;
}

function showAlert(message, type = 'danger') {
    // Guardar la notificación
    notificationsList.unshift({ message, type, time: new Date() });
    unreadNotifCount++;
    renderNotifications();

    const alert = document.createElement('div');
    alert.className = `alert ${type}`;

    let icon = 'error_outline';
    if (type === 'success') icon = 'check_circle_outline';
    if (type === 'warning') icon = 'warning_amber';

    alert.innerHTML = `
        <span class="material-icons-outlined">${icon}</span>
        <div>${message}</div>
    `;

    alertArea.appendChild(alert);

    setTimeout(() => {
        alert.style.opacity = '0';
        setTimeout(() => alert.remove(), 300);
    }, 5000);
}

function renderNotifications() {
    const badge = document.getElementById('notificationBadge');
    if (!badge) return;
    
    if (unreadNotifCount > 0) {
        badge.textContent = unreadNotifCount;
        badge.style.display = 'flex';
    } else {
        badge.style.display = 'none';
    }

    const listEl = document.getElementById('notificationList');
    if (!listEl) return;
    
    if (notificationsList.length === 0) {
        listEl.innerHTML = '<div class="empty-notif" style="padding: 16px; text-align: center; color: var(--text-secondary); font-size: 13px;">No hay notificaciones nuevas</div>';
        return;
    }

    listEl.innerHTML = '';
    notificationsList.forEach(notif => {
        let icon = 'error_outline';
        if (notif.type === 'success') icon = 'check_circle_outline';
        if (notif.type === 'warning') icon = 'warning_amber';

        const timeStr = notif.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const item = document.createElement('div');
        item.className = `notif-item ${notif.type}`;
        item.innerHTML = `
            <span class="material-icons-outlined notif-icon">${icon}</span>
            <div class="notif-content">
                <div class="notif-text">${notif.message}</div>
                <div class="notif-time">${timeStr}</div>
            </div>
        `;
        listEl.appendChild(item);
    });
}

function isDoctorAvailable(docId, date, time) {
    // Retornamos true para desbloquear a todos los médicos en todo momento
    return true;
}

function isDoctorAssignedElsewhere(docId, date, time) {
    if (!schedule[date]) return false;

    for (const pId in schedule[date]) {
        if (schedule[date][pId][time] === docId) {
            return true;
        }
    }
    return false;
}

function assignDoctor(date, pavilionId, time, docId) {
    if (!docId) {
        // Clear assignment
        if (schedule[date]?.[pavilionId]) {
            schedule[date][pavilionId][time] = null;
        }
        renderBoard();
        return true;
    }

    const doc = doctors.find(d => d.id === docId);

    // Conflict Check 1: Is available?
    if (!isDoctorAvailable(docId, date, time)) {
        showAlert(`Conflicto: ${doc.name} ha marcado como NO DISPONIBLE este bloque.`, 'danger');
        return false;
    }

    // Conflict Check 2: Assigned elsewhere?
    if (isDoctorAssignedElsewhere(docId, date, time)) {
        showAlert(`Conflicto: ${doc.name} ya está asignado a otro pabellón en este bloque.`, 'warning');
        return false;
    }

    // Assign
    if (!schedule[date]) schedule[date] = {};
    if (!schedule[date][pavilionId]) schedule[date][pavilionId] = {};

    schedule[date][pavilionId][time] = docId;

    showAlert(`Asignación exitosa: ${doc.name} asignado al ${pavilions.find(p => p.id === pavilionId).name}.`, 'success');
    renderBoard();
    return true;
}

function autoFill() {
    let filledCount = 0;
    const weekDates = [];
    for (let i = 0; i < 14; i++) {
        weekDates.push(formatDate(addDays(currentDate, i)));
    }

    weekDates.forEach(date => {
        if (checkIsLocked(date)) return; // Don't auto-fill locked days

        pavilions.forEach(pav => {
            ['AM', 'PM'].forEach(time => {
                // If empty
                const currentAssigned = schedule[date]?.[pav.id]?.[time];
                if (!currentAssigned) {
                    // Find available doctor
                    const availableDoc = doctors.find(d =>
                        isDoctorAvailable(d.id, date, time) &&
                        !isDoctorAssignedElsewhere(d.id, date, time)
                    );

                    if (availableDoc) {
                        if (!schedule[date]) schedule[date] = {};
                        if (!schedule[date][pav.id]) schedule[date][pav.id] = {};
                        schedule[date][pav.id][time] = availableDoc.id;
                        filledCount++;
                    }
                }
            });
        });
    });

    if (filledCount > 0) {
        showAlert(`Auto-completado: Se asignaron ${filledCount} bloques automáticamente.`, 'success');
        renderBoard();
    } else {
        showAlert('Auto-completado: No se encontraron médicos disponibles para llenar bloques vacíos.', 'warning');
    }
}

function clearBoard() {
    let clearedCount = 0;
    const weekDates = [];
    for(let i=0; i<14; i++) {
        weekDates.push(formatDate(addDays(currentDate, i)));
    }
    
    weekDates.forEach(date => {
        if(checkIsLocked(date)) return; // Don't clear locked days
        
        pavilions.forEach(pav => {
            ['AM', 'PM'].forEach(time => {
                if (schedule[date]?.[pav.id]?.[time]) {
                    schedule[date][pav.id][time] = null;
                    clearedCount++;
                }
            });
        });
    });
    
    if (clearedCount > 0) {
        showAlert(`Limpieza: Se eliminaron ${clearedCount} asignaciones de la pizarra actual.`, 'success');
        renderBoard();
    } else {
        showAlert('Limpieza: No hay asignaciones para eliminar en esta semana.', 'warning');
    }
}

function setupEventListeners() {
    document.getElementById('closeModal').addEventListener('click', closeAssignModal);
    document.getElementById('cancelAssign').addEventListener('click', closeAssignModal);

    document.getElementById('confirmAssign').addEventListener('click', () => {
        const docId = modalDoctorSelect.value;
        const success = assignDoctor(currentAssignData.date, currentAssignData.pavilionId, currentAssignData.time, docId);
        if (success) closeAssignModal();
    });

    document.getElementById('autoFillBtn').addEventListener('click', autoFill);
    document.getElementById('clearBoardBtn').addEventListener('click', clearBoard);

    // Next/Prev week navigation
    document.getElementById('nextWeek').addEventListener('click', () => {
        currentDate = addDays(currentDate, 14);
        updateDateRangeLabel();
        renderBoard();
    });

    document.getElementById('prevWeek').addEventListener('click', () => {
        currentDate = addDays(currentDate, -14);
        updateDateRangeLabel();
        renderBoard();
    });

    // Navigation logic
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();

            // Handle active state in sidebar
            document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            // Handle views
            const targetId = item.getAttribute('data-target');
            if (targetId) {
                document.querySelectorAll('.view-section').forEach(section => section.classList.remove('active'));
                const targetSection = document.getElementById(targetId);
                if (targetSection) targetSection.classList.add('active');
            }
        });
    });

    // Notificaciones toggle
    const notifBtn = document.getElementById('notificationBtn');
    const notifDropdown = document.getElementById('notificationDropdown');
    
    if (notifBtn && notifDropdown) {
        notifBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            notifDropdown.classList.toggle('active');
            if (notifDropdown.classList.contains('active')) {
                unreadNotifCount = 0;
                renderNotifications();
            }
        });

        document.getElementById('clearNotifBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            notificationsList = [];
            unreadNotifCount = 0;
            renderNotifications();
            notifDropdown.classList.remove('active');
        });

        document.addEventListener('click', (e) => {
            if (!notifDropdown.contains(e.target) && !notifBtn.contains(e.target)) {
                notifDropdown.classList.remove('active');
            }
        });
    }

    // Add Doctor Modal Logic
    const addDoctorModal = document.getElementById('addDoctorModal');
    const openAddDoctorBtn = document.getElementById('openAddDoctorModalBtn');
    
    if (openAddDoctorBtn) {
        openAddDoctorBtn.addEventListener('click', () => {
            addDoctorModal.classList.add('active');
        });
    }
    
    const closeAddBtn = document.getElementById('closeAddDoctorModal');
    const cancelAddBtn = document.getElementById('cancelAddDoctor');
    const confirmAddBtn = document.getElementById('confirmAddDoctor');
    
    if (closeAddBtn) closeAddBtn.addEventListener('click', () => addDoctorModal.classList.remove('active'));
    if (cancelAddBtn) cancelAddBtn.addEventListener('click', () => addDoctorModal.classList.remove('active'));
    
    if (confirmAddBtn) {
        confirmAddBtn.addEventListener('click', () => {
            const nameInput = document.getElementById('newDoctorName').value.trim();
            const specInput = document.getElementById('newDoctorSpec').value.trim();
            
            if (!nameInput || !specInput) {
                showAlert('Por favor, ingresa el nombre y la especialidad.', 'warning');
                return;
            }
            
            const newId = 'd' + (doctors.length + 1);
            const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6', '#f43f5e'];
            const randomColor = colors[Math.floor(Math.random() * colors.length)];
            
            doctors.push({
                id: newId,
                name: nameInput,
                spec: specInput,
                color: randomColor
            });
            
            // Add default availability map
            availability[newId] = {};
            
            // Clear current list and re-render both modal select and full doctors list
            document.getElementById('modalDoctorSelect').innerHTML = '<option value="">-- Seleccione --</option>';
            const fullList = document.getElementById('fullDoctorsList');
            if (fullList) fullList.innerHTML = '';
            
            renderDoctorsList();
            
            // Clear and close modal
            document.getElementById('newDoctorName').value = '';
            document.getElementById('newDoctorSpec').value = '';
            addDoctorModal.classList.remove('active');
            
            showAlert(`Médico agregado: ${nameInput}`, 'success');
        });
    }
}

function updateDateRangeLabel() {
    const end = addDays(currentDate, 13);
    const options = { day: 'numeric', month: 'short' };
    const str1 = currentDate.toLocaleDateString('es-ES', options);
    const str2 = end.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
    document.getElementById('currentDateRange').textContent = `${str1} - ${str2}`;
}

updateDateRangeLabel();

function renderExtendedCalendar() {
    const extBody = document.getElementById('extCalendarBody');
    if (!extBody) return;
    
    extBody.innerHTML = '';
    
    const pavNames = ['PABELLÓN 1', 'PABELLÓN 2', 'PABELLÓN 3', 'PABELLÓN 4'];
    const shifts = [
        { label: 'DÍA (08:00 - 16:00)', id: 'DIA' },
        { label: 'TARDE (16:00 - 00:00)', id: 'TAR' },
        { label: 'NOCHE (00:00 - 08:00)', id: 'NOC' }
    ];
    
    pavNames.forEach((pavName, pavIndex) => {
        const row = document.createElement('div');
        row.className = 'ext-pav-row';
        
        // Pavilion Info Column
        let shiftsHtml = '';
        shifts.forEach(s => {
            shiftsHtml += `<div class="shift-label">${s.label}</div>`;
        });
        
        const pavInfo = `
            <div class="ext-pav-info">
                <div class="pav-title-area">
                    <span class="material-icons-outlined">bed</span> ${pavName}
                </div>
                <div class="pav-shifts">
                    ${shiftsHtml}
                </div>
            </div>
        `;
        
        // 7 Days Columns
        let daysHtml = '';
        for (let day = 0; day < 7; day++) {
            daysHtml += '<div class="ext-day-col">';
            shifts.forEach((shift, sIndex) => {
                let cellClass = '';
                let docName = 'Dr. Pérez';
                
                // Static demo generation based on prototype visual patterns
                const rand = Math.random();
                if (pavIndex === 1 && day === 2 && sIndex === 0) { cellClass = 'cell-warning'; docName = 'Dr. Martínez'; }
                else if (pavIndex === 2 && day === 2 && sIndex === 1) { cellClass = 'cell-danger'; docName = 'Dra. Salinas'; }
                else if (pavIndex === 3 && day === 2 && sIndex === 1) { cellClass = 'cell-info'; docName = 'Dra. Acuña'; }
                else if (pavIndex === 2 && day === 4 && sIndex === 0) { cellClass = 'cell-warning'; docName = 'Dra. Castillo'; }
                else if (rand < 0.05) { cellClass = 'cell-warning'; docName = 'Dr. Ortiz'; }
                else if (rand < 0.08) { cellClass = 'cell-danger'; docName = 'Sin Asignar'; }
                else if (rand < 0.12) { cellClass = 'cell-info'; docName = 'Vacaciones'; }
                else if (rand < 0.15) { cellClass = 'cell-success'; docName = 'Refuerzo'; }
                else {
                    const names = ['Dr. Pérez', 'Dra. Gómez', 'Dr. Rojas', 'Dra. Silva', 'Dr. Torres', 'Dr. Vargas', 'Dra. Díaz', 'Dr. Soto', 'Dr. Vega', 'Dr. León', 'Dr. Navarro', 'Dra. Morales', 'Dr. Fuentes', 'Dra. Rivas', 'Dr. Medina', 'Dr. Palma', 'Dr. Castro', 'Dr. Ibarra'];
                    docName = names[Math.floor(Math.random() * names.length)];
                }
                
                daysHtml += `<div class="ext-shift-cell ${cellClass}">${docName}</div>`;
            });
            daysHtml += '</div>';
        }
        
        row.innerHTML = pavInfo + daysHtml;
        extBody.appendChild(row);
    });
}
