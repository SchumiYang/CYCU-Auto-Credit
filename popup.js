/**
 * 學分檢查助手 - Popup 介面模組
 * 負責處理彈出視窗的資料顯示和用戶互動
 */

// 常數定義
const STORAGE_KEYS = {
    FREE_CREDITS_DATA: 'freeCreditsData',
    TOTAL_COMPLETED_CREDITS: 'totalCompletedCredits',
    LAST_UPDATED: 'lastUpdated',
    MESSAGE: 'message'
};

const TIMEOUT_DURATION = 5000; // 5秒超時

/**
 * 從 Chrome Storage 讀取自由學分資料並顯示
 */
function loadFreeCreditsData() {
    const resultDiv = document.getElementById("result");
    
    if (!resultDiv) {
        console.error('找不到結果顯示區域');
        return;
    }
    
    // 顯示載入狀態
    showLoadingState(resultDiv);
    
    // 設置超時機制
    const timeoutId = setTimeout(() => {
        showNoData('載入超時', null, '請重新整理或檢查網路連線');
    }, TIMEOUT_DURATION);
    
    // 讀取 Storage 資料
    chrome.storage.local.get(Object.values(STORAGE_KEYS), function(result) {
        clearTimeout(timeoutId);
        handleStorageResult(result);
    });
}

/**
 * 顯示載入狀態
 * @param {HTMLElement} container - 容器元素
 */
function showLoadingState(container) {
    container.innerHTML = '<div class="loading">載入中...</div>';
}

/**
 * 處理 Storage 讀取結果
 * @param {Object} result - Storage 讀取結果
 */
function handleStorageResult(result) {
    console.log('Storage 讀取結果:', result);
    
    if (chrome.runtime.lastError) {
        console.error('Storage 錯誤:', chrome.runtime.lastError);
        showError('讀取資料時發生錯誤：' + chrome.runtime.lastError.message);
        return;
    }
    
    if (hasValidData(result)) {
        console.log('顯示找到的資料，數量:', result.freeCreditsData.length);
        showDataFound(result.freeCreditsData, result.totalCompletedCredits, result.lastUpdated);
    } else if (result.message) {
        console.log('顯示訊息:', result.message);
        showNoData(result.message, result.lastUpdated);
    } else {
        console.log('沒有找到任何資料');
        showNoData('尚未找到額外自由學分', null, '請先在有自由選修課程的頁面執行檢查');
    }
}

/**
 * 檢查是否有有效的資料
 * @param {Object} result - Storage 結果
 * @returns {boolean} 是否有有效資料
 */
function hasValidData(result) {
    return result.freeCreditsData && 
           Array.isArray(result.freeCreditsData) && 
           result.freeCreditsData.length > 0;
}

/**
 * 顯示找到資料的狀態
 * @param {Array} data - 課程資料陣列
 * @param {number} totalCompletedCredits - 總已修習學分數
 * @param {string} lastUpdated - 最後更新時間
 */
function showDataFound(data, totalCompletedCredits, lastUpdated) {
    const resultDiv = document.getElementById("result");
    
    if (!resultDiv) {
        console.error('找不到結果顯示區域');
        return;
    }
    
    const html = generateDataFoundHTML(data, totalCompletedCredits, lastUpdated);
    resultDiv.innerHTML = html;
}

/**
 * 生成找到資料的 HTML
 * @param {Array} data - 課程資料陣列
 * @param {number} totalCompletedCredits - 總已修習學分數
 * @param {string} lastUpdated - 最後更新時間
 * @returns {string} HTML 字串
 */
function generateDataFoundHTML(data, totalCompletedCredits, lastUpdated) {
    let html = `
        <div class="data-summary">
            <h3>整理後所有自由學分</h3>
            <div class="count">${totalCompletedCredits || 0}</div>
            <div class="update-time">最後更新: ${formatDateTime(lastUpdated)}</div>
        </div>
        
        <div class="course-list">
    `;
    
    data.forEach((item, index) => {
        html += generateCourseItemHTML(item, index);
    });
    
    html += '</div>';
    return html;
}

/**
 * 生成單一課程項目的 HTML
 * @param {Object} item - 課程資料物件
 * @param {number} index - 索引
 * @returns {string} HTML 字串
 */
function generateCourseItemHTML(item, index) {
    return `
        <div class="course-item">
            <div class="course-number">第 ${item.rowIndex} 筆課程</div>
            <div class="course-content">${escapeHtml(item.content)}</div>
        </div>
    `;
}

/**
 * 顯示沒有資料的狀態
 * @param {string} message - 主要訊息
 * @param {string} lastUpdated - 最後更新時間
 * @param {string} subtitle - 副標題
 */
function showNoData(message, lastUpdated, subtitle = null) {
    const resultDiv = document.getElementById("result");
    
    if (!resultDiv) {
        console.error('找不到結果顯示區域');
        return;
    }
    
    const html = generateNoDataHTML(message, lastUpdated, subtitle);
    resultDiv.innerHTML = html;
}

/**
 * 生成沒有資料的 HTML
 * @param {string} message - 主要訊息
 * @param {string} lastUpdated - 最後更新時間
 * @param {string} subtitle - 副標題
 * @returns {string} HTML 字串
 */
function generateNoDataHTML(message, lastUpdated, subtitle) {
    let html = `
        <div class="no-data">
            <div class="icon">📚</div>
            <h3>${message}</h3>
    `;
    
    if (subtitle) {
        html += `<p>${subtitle}</p>`;
    }
    
    if (lastUpdated) {
        html += `<p><small>最後更新: ${formatDateTime(lastUpdated)}</small></p>`;
    }
    
    html += '</div>';
    return html;
}

/**
 * 顯示錯誤訊息
 * @param {string} message - 錯誤訊息
 */
function showError(message) {
    const resultDiv = document.getElementById("result");
    
    if (!resultDiv) {
        console.error('找不到結果顯示區域');
        return;
    }
    
    resultDiv.innerHTML = `
        <div class="error-message">
            <strong>⚠️ 錯誤</strong><br>
            ${message}
        </div>
    `;
}

/**
 * 格式化日期時間
 * @param {string} dateString - 日期字串
 * @returns {string} 格式化後的日期時間
 */
function formatDateTime(dateString) {
    if (!dateString) return '未知';
    
    try {
        const date = new Date(dateString);
        return date.toLocaleString('zh-TW', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    } catch (e) {
        console.error('日期格式化錯誤:', e);
        return '格式錯誤';
    }
}

/**
 * HTML 轉義函數
 * @param {string} text - 原始文字
 * @returns {string} 轉義後的 HTML
 */
function escapeHtml(text) {
    if (typeof text !== 'string') {
        return '';
    }
    
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * 重新整理頁面
 */
function refreshPage() {
    chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (chrome.runtime.lastError) {
            console.error('取得分頁資訊失敗:', chrome.runtime.lastError);
            return;
        }
        
        if (tabs[0]) {
            chrome.tabs.reload(tabs[0].id, function() {
                if (chrome.runtime.lastError) {
                    console.error('重新整理頁面失敗:', chrome.runtime.lastError);
                    return;
                }
                // 關閉 popup
                window.close();
            });
        } else {
            console.error('找不到活躍的分頁');
        }
    });
}

/**
 * 初始化事件監聽器
 */
function initializeEventListeners() {
    // 綁定重新整理按鈕事件
    const refreshBtn = document.getElementById('refreshBtn');
    
    if (refreshBtn) {
        refreshBtn.addEventListener('click', refreshPage);
    } else {
        console.warn('找不到重新整理按鈕');
    }
    
    // 添加鍵盤快捷鍵支援
    document.addEventListener('keydown', handleKeyboardShortcuts);
    
    // 禁用右鍵選單
    document.addEventListener('contextmenu', function(e) {
        e.preventDefault();
    });
}

/**
 * 處理鍵盤快捷鍵
 * @param {KeyboardEvent} e - 鍵盤事件
 */
function handleKeyboardShortcuts(e) {
    if (e.ctrlKey || e.metaKey) {
        switch(e.key) {
            case 'r':
                e.preventDefault();
                refreshPage();
                break;
            case 'l':
                e.preventDefault();
                loadFreeCreditsData();
                break;
        }
    }
}

/**
 * 初始化應用程式
 */
function initializeApp() {
    try {
        // 載入資料
        loadFreeCreditsData();
        
        // 初始化事件監聽器
        initializeEventListeners();
        
        console.log('Popup 應用程式初始化完成');
    } catch (error) {
        console.error('Popup 應用程式初始化失敗:', error);
        showError('應用程式初始化失敗，請重新載入');
    }
}

// 頁面載入時執行初始化
document.addEventListener('DOMContentLoaded', initializeApp);