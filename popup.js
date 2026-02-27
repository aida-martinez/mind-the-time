const COMMON_TIMEZONES = Intl.supportedValuesOf('timeZone');

const STORAGE_KEY = 'mind_the_time_clocks';

document.addEventListener('DOMContentLoaded', () => {
  const addBtn = document.getElementById('add-btn');
  const addPanel = document.getElementById('add-panel');
  const timezoneInput = document.getElementById('timezone-input');
  const timezoneList = document.getElementById('timezone-list');
  const confirmAddBtn = document.getElementById('confirm-add');
  const clockList = document.getElementById('clock-list');
  const emptyState = document.getElementById('empty-state');

  let clocks = [];

  // Initialize
  loadClocks();
  populateTimezones();
  startTicker();

  // Event Listeners
  addBtn.addEventListener('click', () => {
    addPanel.classList.toggle('hidden');
  });

  confirmAddBtn.addEventListener('click', () => {
    const zone = timezoneInput.value;
    if (zone && COMMON_TIMEZONES.includes(zone)) {
      addClock(zone);
      addPanel.classList.add('hidden');
      timezoneInput.value = "";
    } else {
        // Optional: Shake animation or error for invalid zone
        timezoneInput.style.borderColor = 'var(--danger-color)';
        setTimeout(() => timezoneInput.style.borderColor = '', 1000);
    }
  });

  // Drag and Drop Logic
  let draggedItem = null;

  clockList.addEventListener('dragstart', (e) => {
    draggedItem = e.target;
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  clockList.addEventListener('dragend', (e) => {
    e.target.classList.remove('dragging');
    draggedItem = null;
    saveOrder();
  });

  clockList.addEventListener('dragover', (e) => {
    e.preventDefault();
    const afterElement = getDragAfterElement(clockList, e.clientY);
    const currentDraggable = document.querySelector('.dragging');
    if (afterElement == null) {
      clockList.appendChild(currentDraggable);
    } else {
      clockList.insertBefore(currentDraggable, afterElement);
    }
  });

  function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.clock-item:not(.dragging)')];

    return draggableElements.reduce((closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset: offset, element: child };
      } else {
        return closest;
      }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
  }

  // Core Functions
  function populateTimezones() {
    // Sort timezones alphabetically
    const sortedZones = [...COMMON_TIMEZONES].sort();
    sortedZones.forEach(zone => {
      const option = document.createElement('option');
      option.value = zone;
      timezoneList.appendChild(option);
    });
  }

  function loadClocks() {
    chrome.storage.sync.get([STORAGE_KEY], (result) => {
      if (result[STORAGE_KEY]) {
        clocks = result[STORAGE_KEY];
      } else {
        // Default clocks if none exist
        clocks = ["UTC", "America/New_York"];
        saveClocks();
      }
      renderClocks();
    });
  }

  function saveClocks() {
    chrome.storage.sync.set({ [STORAGE_KEY]: clocks });
    checkEmptyState();
  }

  function saveOrder() {
    const newOrder = [];
    clockList.querySelectorAll('.clock-item').forEach(item => {
      newOrder.push(item.dataset.zone);
    });
    clocks = newOrder;
    saveClocks();
  }

  function addClock(zone) {
    if (!clocks.includes(zone)) {
      clocks.push(zone);
      saveClocks();
      renderClocks();
    }
  }

  function removeClock(zone) {
    clocks = clocks.filter(c => c !== zone);
    saveClocks();
    renderClocks();
  }

  function renderClocks() {
    clockList.innerHTML = '';
    clocks.forEach(zone => {
      const li = document.createElement('li');
      li.className = 'clock-item';
      li.draggable = true;
      li.dataset.zone = zone;
      
      const city = zone.split('/').pop().replace('_', ' ');
      
      li.innerHTML = `
        <div class="clock-info">
          <span class="city-name">${city}</span>
          <div class="time-wrapper">
             <span class="time-display" data-zone="${zone}">--:--</span>
             <span class="time-diff" data-zone="${zone}"></span>
          </div>
        </div>
        <div class="clock-actions">
          <button class="delete-btn" aria-label="Remove clock">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M18 6L6 18M6 6L18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
        </div>
      `;

      li.querySelector('.delete-btn').addEventListener('click', () => removeClock(zone));
      clockList.appendChild(li);
    });
    updateTimes();
    checkEmptyState();
  }

  function updateTimes() {
    const displays = document.querySelectorAll('.time-display');
    const diffs = document.querySelectorAll('.time-diff');
    const now = new Date();
    
    displays.forEach(display => {
      const zone = display.dataset.zone;
      try {
        const timeString = new Intl.DateTimeFormat('en-US', {
          timeZone: zone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).format(now);
        display.textContent = timeString;
      } catch (e) {
        console.error(`Error formatting time for ${zone}`, e);
        display.textContent = "Error";
      }
    });

    diffs.forEach(diff => {
        const zone = diff.dataset.zone;
        try {
            const now = new Date();
            // Get UTC string for both zones to compare timestamps
            const localDate = new Date(now.toLocaleString('en-US', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }));
            const targetDate = new Date(now.toLocaleString('en-US', { timeZone: zone }));
            
            // Calculate difference in hours
            const diffHours = (targetDate.getTime() - localDate.getTime()) / (1000 * 60 * 60);
            
            // Format string
            let diffString = '';
            if (Math.abs(diffHours) < 0.01) {
                diffString = 'Same time';
            } else {
                const sign = diffHours > 0 ? '+' : '';
                // Handle half hours if necessary, but usually integer hours
                const hours = Math.floor(Math.abs(diffHours));
                const minutes = Math.round((Math.abs(diffHours) - hours) * 60);
                
                diffString = `${sign}${diffHours > 0 ? Math.floor(diffHours) : Math.ceil(diffHours)}`;
                if (minutes > 0) diffString += `:${minutes.toString().padStart(2, '0')}`;
                diffString += ' hrs';
            }
            diff.textContent = diffString;
        } catch (e) {
            diff.textContent = '';
        }
    });
  }

  function startTicker() {
    updateTimes();
    setInterval(updateTimes, 1000);
  }

  function checkEmptyState() {
    if (clocks.length === 0) {
      emptyState.classList.remove('hidden');
    } else {
      emptyState.classList.add('hidden');
    }
  }
});
