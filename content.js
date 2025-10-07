/**
 * 學分檢查助手 - 主要功能模組
 * 用於自動檢查和整理修課紀錄的歸類
 */

// 全域變數
let hasExecuted = false;

/**
 * 取得指定按鈕文字對應的課程列表
 * @param {string} buttonText - 按鈕文字內容
 * @returns {Object} 包含課程資料的物件
 */
function getListOfLessons(buttonText) {
    const divs = document.querySelectorAll('div[bis_skin_checked="1"]');
    
    let foundAny = false;
    let processedDivs = new Set();
    let tableData = [];
    
    divs.forEach((div) => {
        const buttons = div.querySelectorAll('button');
        
        buttons.forEach(button => {
            if (button.textContent.trim().includes(buttonText)) {
                const targetDiv = button.closest('div[bis_skin_checked="1"]');
                
                if (targetDiv && !processedDivs.has(targetDiv)) {
                    processedDivs.add(targetDiv);
                    foundAny = true;
                    
                    const tbody = targetDiv.querySelector('table tbody');
                    
                    if (tbody) {
                        const trs = tbody.querySelectorAll('tr');
                        
                        // console.log(`在"${buttonText}"分類中有 ${trs.length} 節課 ${button.textContent.trim()}`);
                        
                        trs.forEach((tr, trIndex) => {
                            const trText = tr.textContent.trim();
                            // console.log(`TR ${trIndex + 1}:`, tr.outerHTML);
                            // console.log(`TR ${trIndex + 1} 文字內容:`, trText);
                            
                            if (trText) {
                                tableData.push({
                                    rowIndex: trIndex + 1,
                                    content: trText,
                                    html: tr.outerHTML,
                                    buttonText: buttonText
                                });
                            }
                            // console.log('---');
                        });
                    } else {
                        console.error(`無法找到表格內容`);
                    }
                    
                    // console.log('='.repeat(50));
                }
            }
        });
    });
    
    if (!foundAny) {
        console.log(`未找到任何包含"${buttonText}"的按鈕`);
        console.log('當前頁面的所有按鈕內容:');
        const allButtons = document.querySelectorAll('button');
        allButtons.forEach((btn, index) => {
            console.log(`按鈕 ${index + 1}: "${btn.textContent.trim()}"`);
        });
    }
    
    return {
        found: foundAny,
        data: tableData,
        count: tableData.length
    };
}

/**
 * 取得指定按鈕文字區塊的 tbody 元素
 * @param {string} buttonText - 按鈕文字內容
 * @param {boolean} requireExceeded - 是否需要已修習學分超過應修習學分
 * @returns {HTMLElement|null} 找到的 tbody 元素或 null
 */
function getSectionTbodyByButtonText(buttonText, requireExceeded = true) {
    const divs = document.querySelectorAll('div[bis_skin_checked="1"]');
    
    for (const div of divs) {
        const buttons = div.querySelectorAll('button');
        
        for (const button of buttons) {
            if (button.textContent.trim().includes(buttonText)) {
                const container = button.closest('div[bis_skin_checked="1"]');
                if (!container) continue;
                
                const fullText = button.textContent.trim();
                const tbody = container.querySelector('table tbody');
                if (!tbody) continue;
                
                if (!requireExceeded) {
                    return tbody;
                }
                
                // 需要超標才回傳
                const { required, completed } = extractRequiredCompletedFromButton(fullText);
                if (typeof required === 'number' && 
                    typeof completed === 'number' && 
                    completed > required) {
                    return tbody;
                }
            }
        }
    }
    
    return null;
}

/**
 * 更新自由選修資料到 Chrome Storage
 * @param {string} freeCreditsButtonText - 自由選修按鈕文字，預設為 '自由選修'
 */
function updateFreeCreditsStorage(freeCreditsButtonText = '自由選修') {
    const result = getListOfLessons(freeCreditsButtonText);
    
    // 取得自由選修按鈕的已修習學分數
    const freeCreditsBody = getSectionTbodyByButtonText(freeCreditsButtonText, false);
    let totalCompletedCredits = 0;
    
    if (freeCreditsBody) {
        const container = freeCreditsBody.closest('div[bis_skin_checked="1"]');
        const button = container?.parentElement?.querySelector('button');
        if (button) {
            const { completed } = extractRequiredCompletedFromButton(button.textContent.trim());
            totalCompletedCredits = completed || 0;
        }
    }
    
    const storageData = {
        freeCreditsData: result.found && result.data.length > 0 ? result.data : [],
        totalCompletedCredits: totalCompletedCredits,
        lastUpdated: new Date().toISOString(),
        ...(result.found && result.data.length === 0 && { message: '未找到自由選修資料' })
    };
    
    chrome.storage.local.set(storageData, function() {
        if (chrome.runtime.lastError) {
            console.error('Storage 更新失敗:', chrome.runtime.lastError);
            return;
        }
        
        if (result.found && result.data.length > 0) {
            console.log('已更新自由選修到 chrome.storage，總已修習學分:', totalCompletedCredits);
        } else {
            console.log('未找到自由選修資料，已存儲空陣列，總已修習學分:', totalCompletedCredits);
        }
    });
}

/**
 * 檢查課程是否符合移動到自由選修的條件
 * @param {HTMLElement} tr - 表格行元素
 * @param {number} queName - 標籤欄位索引
 * @param {number} required - 應修習學分數
 * @param {number} currentCompleted - 目前已修習學分數
 * @returns {boolean} 是否符合條件
 */
function isValidCourse(tr, queName, required, currentCompleted) {
    const tds = tr.querySelectorAll('td');
    if (tds.length < 6) return false;
    
    // 檢查最後一個td數字 > 60 (成績)
    const lastTdNumber = parseInt(tds[tds.length - 1].textContent.match(/(\d+)/)?.[1] || '0', 10);
    if (lastTdNumber <= 60) return false;
    
    // 檢查倒數第二個td學分數
    const secondLastTdNumber = parseInt(tds[tds.length - 2].textContent.match(/(\d+)/)?.[1] || '0', 10);
    const newCompleted = currentCompleted - secondLastTdNumber;
    if (newCompleted < required) return false;
    
    // 檢查標籤欄位是否符合特定標籤
    const validTags = [
        '<span>(跨)</span>', 
        '<span>(就)</span>', 
        '<span>(P)</span>', 
        '<span>(微)</span>', 
        '<span>(輔)</span>', 
        '<span>(雙)</span>'
    ];
    const tagTdHtml = tds[queName].innerHTML;
    return validTags.some(tag => tagTdHtml.includes(tag));
}

/**
 * 將符合條件的課程複製到自由選修表格
 * @param {string} sourceButtonText - 來源按鈕文字
 * @param {string} targetButtonText - 目標按鈕文字，預設為 '自由選修'
 * @returns {Object} 操作結果物件
 */
function checkFreeCredits(sourceButtonText, targetButtonText = '自由選修') {
    const sourceBody = getSectionTbodyByButtonText(sourceButtonText, true);
    const targetBody = getSectionTbodyByButtonText(targetButtonText, false);
    
    if (!sourceBody || !targetBody) {
        console.log(`${sourceButtonText}條件不符`);
        return { success: false, reason: 'tbody_not_found' };
    }

    // 取得按鈕文字並解析學分數
    const container = sourceBody.closest('div[bis_skin_checked="1"]');
    const sourceButton = container?.parentElement?.querySelector('button');
    
    if (!sourceButton) {
        console.log('無法取得按鈕文字');
        return { success: false, reason: 'no_button_text' };
    }
    
    const { required, completed } = extractRequiredCompletedFromButton(sourceButton.textContent.trim());
    
    if (!(typeof required === 'number' && typeof completed === 'number' && completed > required)) {
        console.log('未達條件（已修習 不大於 應修習），不進行搬移');
        return { success: false, reason: 'condition_not_met' };
    }
    
    // 尋找符合條件的課程
    const rows = Array.from(sourceBody.querySelectorAll('tr'));
    if (rows.length === 0) {
        console.log('來源沒有任何資料列');
        return { success: false, reason: 'no_source_rows' };
    }
    
    const validRows = findValidCourses(rows, required, completed, 5);
    
    if (validRows.length === 0) {
        console.log('沒有符合條件的課程');
        return { success: false, reason: 'no_valid_rows' };
    }
    
    // 複製課程並更新按鈕文字
    const totalCreditsMoved = moveCoursesToTarget(validRows, targetBody, container);
    
    // 更新 storage
    updateFreeCreditsStorage(targetButtonText);
    
    console.log(`已將 ${sourceButtonText} 的 ${validRows.length} 筆課程加入至 ${targetButtonText}，共 ${totalCreditsMoved} 學分`);
    return { success: true, added: validRows.length, creditsMoved: totalCreditsMoved };
}

/**
 * 尋找符合條件的課程
 * @param {Array} rows - 課程行陣列
 * @param {number} required - 應修習學分數
 * @param {number} completed - 已修習學分數
 * @param {number} tagIndex - 標籤欄位索引
 * @returns {Array} 符合條件的課程陣列
 */
function findValidCourses(rows, required, completed, tagIndex) {
    const validRows = [];
    let currentCompleted = completed;
    
    for (let i = rows.length - 1; i >= 0 && validRows.length < 2; i--) {
        const tr = rows[i];
        if (isValidCourse(tr, tagIndex, required, currentCompleted)) {
            validRows.push(tr);
            // 更新已修習學分數
            const secondLastTdNumber = parseInt(
                tr.querySelectorAll('td')[tr.querySelectorAll('td').length - 2]
                    .textContent.match(/(\d+)/)?.[1] || '0', 10
            );
            currentCompleted -= secondLastTdNumber;
        }
    }
    
    return validRows;
}

/**
 * 將課程移動到目標表格
 * @param {Array} validRows - 符合條件的課程陣列
 * @param {HTMLElement} targetBody - 目標表格主體
 * @param {HTMLElement} container - 來源容器
 * @returns {number} 移動的總學分數
 */
function moveCoursesToTarget(validRows, targetBody, container) {
    let totalCreditsMoved = 0;
    
    validRows.forEach(tr => {
        const clone = tr.cloneNode(true);
        targetBody.appendChild(clone);
        
        // 更新標籤
        const tagTd = tr.querySelectorAll('td')[5];
        tagTd.innerHTML = `<span>(自由)</span>` + tagTd.innerHTML;
        
        // 計算學分數（第9個td）
        const creditsText = tr.querySelectorAll('td')[8]?.textContent.trim();
        const creditsMatch = creditsText?.match(/(\d+)/);
        if (creditsMatch) {
            totalCreditsMoved += parseInt(creditsMatch[1], 10);
        }
    });
    
    // 更新按鈕文字
    const sourceContainerWithButton = container.parentElement;
    const targetContainer = targetBody.closest('div[bis_skin_checked="1"]').parentElement;
    updateButtonTexts(sourceContainerWithButton, targetContainer, totalCreditsMoved);
    
    return totalCreditsMoved;
}

/**
 * 檢查通識基礎必修課程並移動到自由選修
 * @param {string} sourceButtonText - 來源按鈕文字，預設為 '通識基礎必修'
 * @param {string} targetButtonText - 目標按鈕文字，預設為 '自由選修'
 * @returns {Object} 操作結果物件
 */
function checkBasicForFreeCredits(sourceButtonText = '通識基礎必修', targetButtonText = '自由選修') {
    const sourceBody = getSectionTbodyByButtonText(sourceButtonText, true);
    const targetBody = getSectionTbodyByButtonText(targetButtonText, false);
    
    if (!sourceBody || !targetBody) {
        console.log(`${sourceButtonText}條件不符`);
        return { success: false, reason: 'tbody_not_found' };
    }

    // 取得按鈕文字並解析學分數
    const container = sourceBody.closest('div[bis_skin_checked="1"]');
    const sourceButton = container?.parentElement?.querySelector('button');
    
    if (!sourceButton) {
        console.log('無法取得按鈕文字');
        return { success: false, reason: 'no_button_text' };
    }
    
    const { required, completed } = extractRequiredCompletedFromButton(sourceButton.textContent.trim());
    
    if (!(typeof required === 'number' && typeof completed === 'number' && completed > required)) {
        console.log('未達條件（已修習 不大於 應修習），不進行搬移');
        return { success: false, reason: 'condition_not_met' };
    }
    
    // 檢查人類課程數量和符合條件的課程
    const rows = Array.from(sourceBody.querySelectorAll('tr'));
    const eligibleRows = findEligibleBasicCourses(rows);
    
    if (eligibleRows.length === 0) {
        console.log('沒有符合條件的課程');
        return { success: false, reason: 'no_eligible_courses' };
    }
    
    // 尋找符合條件的課程
    const validRows = findValidCourses(eligibleRows, required, completed, 6);
    
    if (validRows.length === 0) {
        console.log('沒有通過 isValidCourse 檢查的課程');
        return { success: false, reason: 'no_valid_rows' };
    }
    
    // 複製課程並更新按鈕文字
    const totalCreditsMoved = moveBasicCoursesToTarget(validRows, targetBody, container);
    
    // 更新 storage
    updateFreeCreditsStorage(targetButtonText);
    
    console.log(`已將 ${sourceButtonText} 的 ${validRows.length} 筆課程加入至 ${targetButtonText}，共 ${totalCreditsMoved} 學分`);
    return { success: true, added: validRows.length, creditsMoved: totalCreditsMoved };
}

/**
 * 尋找符合通識基礎必修條件的課程
 * @param {Array} rows - 課程行陣列
 * @returns {Array} 符合條件的課程陣列
 */
function findEligibleBasicCourses(rows) {
    // 檢查"人類"課程數量
    const humanCourses = rows.filter(tr => {
        const firstTd = tr.querySelectorAll('td')[0];
        return firstTd?.textContent.trim() === '人類';
    });
    
    if (humanCourses.length <= 2) {
        console.log(`人類課程數量 ${humanCourses.length} <= 2，不符合條件`);
        return [];
    }
    
    // 檢查第三個td內容，找出符合條件的課程
    const group1 = [
        "台灣政治與民主", 
        "法律與現代生活", 
        "當代人權議題與挑戰", 
        "生活社會學", 
        "全球化大議題", 
        "經濟學的世界"
    ];
    const group2 = ["區域文明史", "文化思想史"];
    
    let group1Count = 0;
    let group2Count = 0;
    const eligibleRows = [];
    
    rows.forEach(tr => {
        const thirdTd = tr.querySelectorAll('td')[2];
        if (!thirdTd) return;
        
        const courseName = thirdTd.textContent.trim();
        if (group1.includes(courseName)) {
            group1Count++;
            if (group1Count > 1) eligibleRows.push(tr); // 第二個開始才算
        } else if (group2.includes(courseName)) {
            group2Count++;
            if (group2Count > 1) eligibleRows.push(tr); // 第二個開始才算
        }
    });
    
    if (eligibleRows.length === 0) {
        console.log('沒有符合條件的課程（group1:', group1Count, 'group2:', group2Count, '）');
    }
    
    return eligibleRows;
}

/**
 * 將通識基礎必修課程移動到目標表格
 * @param {Array} validRows - 符合條件的課程陣列
 * @param {HTMLElement} targetBody - 目標表格主體
 * @param {HTMLElement} container - 來源容器
 * @returns {number} 移動的總學分數
 */
function moveBasicCoursesToTarget(validRows, targetBody, container) {
    let totalCreditsMoved = 0;
    
    validRows.forEach(tr => {
        const clone = tr.cloneNode(true);
        // 移除第一個 td（因為通識基礎必修比其他的多一個 td）
        const firstTd = clone.querySelector('td');
        if (firstTd) {
            firstTd.remove();
        }
        targetBody.appendChild(clone);
        
        // 更新標籤（注意索引不同）
        const tagTd = tr.querySelectorAll('td')[6];
        tagTd.innerHTML = `<span>(自由)</span>` + tagTd.innerHTML;
        
        // 計算學分數（第9個td）
        const creditsText = tr.querySelectorAll('td')[9]?.textContent.trim();
        const creditsMatch = creditsText?.match(/(\d+)/);
        if (creditsMatch) {
            totalCreditsMoved += parseInt(creditsMatch[1], 10);
        }
    });
    
    // 更新按鈕文字
    const sourceContainerWithButton = container.parentElement;
    const targetContainer = targetBody.closest('div[bis_skin_checked="1"]').parentElement;
    updateButtonTexts(sourceContainerWithButton, targetContainer, totalCreditsMoved);
    
    return totalCreditsMoved;
}

/**
 * 更新按鈕文字中的已修習學分數
 * @param {HTMLElement} sourceContainer - 來源容器
 * @param {HTMLElement} targetContainer - 目標容器
 * @param {number} creditsMoved - 移動的學分數
 */
function updateButtonTexts(sourceContainer, targetContainer, creditsMoved) {
    // console.log('updateButtonTexts 開始執行');
    // console.log('sourceContainer:', sourceContainer);
    // console.log('targetContainer:', targetContainer);
    // console.log('creditsMoved:', creditsMoved);
    
    // 更新來源按鈕：已修習 - 移過去的學分
    updateButtonCredits(sourceContainer, -creditsMoved, '來源');
    
    // 更新目標按鈕：已修習 + 移過去的學分
    updateButtonCredits(targetContainer, creditsMoved, '目標');
}

/**
 * 更新單一按鈕的學分數
 * @param {HTMLElement} container - 按鈕容器
 * @param {number} creditsChange - 學分數變化（正數為增加，負數為減少）
 * @param {string} buttonType - 按鈕類型（用於日誌）
 */
function updateButtonCredits(container, creditsChange, buttonType) {
    const button = container.querySelector('button');
    // console.log(`${buttonType}Button:`, button);
    
    if (button) {
        const buttonText = button.textContent.trim();
        // console.log(`${buttonType}按鈕原始文字:`, buttonText);
        
        const { required, completed } = extractRequiredCompletedFromButton(buttonText);
        // console.log('解析結果:', { required, completed });
        
        if (typeof completed === 'number') {
            const newCompleted = completed + creditsChange;
            const newText = buttonText.replace(/(已|己)\s*修\s*習\s*\d+\s*學\s*分/, `己修習${newCompleted}學分`);
            button.textContent = newText;
            // console.log(`${buttonType}按鈕已更新：${newText}`);
        }
    }
}

/**
 * 重製 Chrome Storage
 */
function resetStorage() {
    chrome.storage.local.clear(function() {
        if (chrome.runtime.lastError) {
            console.error('Storage 重製失敗:', chrome.runtime.lastError);
            return;
        }
        // console.log('已重製 chrome.storage');
    });
}

/**
 * 解析按鈕文字中的應修習與已修習學分數
 * @param {string} text - 按鈕文字內容
 * @returns {Object} 包含應修習和已修習學分數的物件
 */
function extractRequiredCompletedFromButton(text) {
    const requiredMatch = text.match(/應\s*修\s*習\s*(\d+)\s*學\s*分/);
    const completedMatch = text.match(/(已|己)\s*修\s*習\s*(\d+)\s*學\s*分/);
    
    const required = requiredMatch ? parseInt(requiredMatch[1], 10) : null;
    const completed = completedMatch ? parseInt(completedMatch[2], 10) : null;
    
    return { required, completed };
}

/**
 * 在頁面就緒後執行查詢
 * @param {string} buttonText - 按鈕文字
 * @param {boolean} shouldLog - 是否記錄日誌
 * @returns {Promise<Object>} 查詢結果
 */
async function runQueryAfterReady(buttonText, shouldLog = true) {
    await waitForPageLoad();
    
    try {
        await waitForElement('div[bis_skin_checked="1"]', 5000);
    } catch (e) {
        // 忽略等待超時，仍嘗試查詢
        console.warn('等待元素超時，繼續執行查詢');
    }
    
    const result = getListOfLessons(buttonText);
    
    if (shouldLog) {
        console.log(result);
    }
    
    return result;
}

/**
 * 查找並記錄自由選修資料
 */
function findAndLogTableContent() {
    if (hasExecuted) {
        console.log('已經執行過查找，跳過重複執行');
        return;
    }
        
    const result = getListOfLessons('自由選修');
    
    // 取得自由選修按鈕的已修習學分數
    const freeCreditsBody = getSectionTbodyByButtonText('自由選修', false);
    let totalCompletedCredits = 0;
    
    if (freeCreditsBody) {
        const container = freeCreditsBody.closest('div[bis_skin_checked="1"]');
        const button = container?.parentElement?.querySelector('button');
        if (button) {
            const { completed } = extractRequiredCompletedFromButton(button.textContent.trim());
            totalCompletedCredits = completed || 0;
        }
    }
    
    // 將資料存儲到 chrome.storage
    const storageData = {
        freeCreditsData: result.found && result.data.length > 0 ? result.data : [],
        totalCompletedCredits: totalCompletedCredits,
        lastUpdated: new Date().toISOString(),
        ...(result.found && result.data.length === 0 && { message: '未找到自由選修資料' })
    };
    
    chrome.storage.local.set(storageData, function() {
        if (chrome.runtime.lastError) {
            console.error('Storage 存儲失敗:', chrome.runtime.lastError);
            return;
        }
        
        if (result.found && result.data.length > 0) {
            // console.log('自由選修資料已存儲到 chrome.storage，總已修習學分:', totalCompletedCredits);
        } else {
            // console.log('未找到自由學分資料，已存儲空陣列，總已修習學分:', totalCompletedCredits);
        }
    });
    
    // 標記為已執行
    hasExecuted = true;
    console.log('查找完成，已標記為執行過');
}

/**
 * 等待頁面完全載入
 * @returns {Promise<void>}
 */
function waitForPageLoad() {
    return new Promise((resolve) => {
        if (document.readyState === 'complete') {
            resolve();
        } else {
            window.addEventListener('load', resolve);
        }
    });
}

/**
 * 等待特定元素出現
 * @param {string} selector - CSS 選擇器
 * @param {number} timeout - 超時時間（毫秒）
 * @returns {Promise<HTMLElement>}
 */
function waitForElement(selector, timeout = 10000) {
    return new Promise((resolve, reject) => {
        const startTime = Date.now();
        
        function check() {
            const element = document.querySelector(selector);
            if (element) {
                resolve(element);
                return;
            }
            
            if (Date.now() - startTime > timeout) {
                reject(new Error(`等待元素 ${selector} 超時`));
                return;
            }
            
            setTimeout(check, 500);
        }
        check();
    });
}

/**
 * 監聽 DOM 變化並重新查找
 */
function observeAndFind() {
    const observer = new MutationObserver(function(mutations) {
        // 如果已經執行過，就不再監聽
        if (hasExecuted) {
            return;
        }
        
        let shouldRecheck = false;
        
        mutations.forEach(function(mutation) {
            if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
                for (let node of mutation.addedNodes) {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        if (node.querySelector && 
                            (node.querySelector('div[bis_skin_checked="1"]') || 
                             node.matches && node.matches('div[bis_skin_checked="1"]'))) {
                            shouldRecheck = true;
                            break;
                        }
                    }
                }
            }
        });
        
        if (shouldRecheck) {
            console.log('檢測到相關內容變化，重新查找...');
            setTimeout(findAndLogTableContent, 1000);
        }
    });
    
    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
    
    // console.log('已啟動 DOM 變化監聽');
}

/**
 * 主要執行函數
 */
async function main() {
    console.log('自由學分檢查助手');
    console.log('當前頁面 URL:', window.location.href);
    
    // 執行插件功能
    await executePlugin();
}

/**
 * 執行插件主要功能
 */
async function executePlugin() {
    // 每次頁面載入時重製 storage
    resetStorage();
    
    try {
        // 等待頁面完全載入
        await waitForPageLoad();
        
        // 等待一段時間讓動態內容載入
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // 嘗試等待目標元素出現
        try {
            await waitForElement('div[bis_skin_checked="1"]', 5000);
        } catch (e) {
            console.log(`${e.message}`);
        }
        
        // 執行課程檢查
        checkFreeCredits('學系選修');
        checkFreeCredits('通識延伸選修');
        checkBasicForFreeCredits();
        
    } catch (error) {
        console.error(`${error.message}`);
    }
}

// 啟動插件
main();
observeAndFind();