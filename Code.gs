// Google Apps Script (Code.gs)
// 이 코드를 복사하여 Google Apps Script 편집기에 붙여넣고 "새 배포"하세요.
// 지원 시트: Members, Matches, Transactions(금전출납부/결의서), Dues(회비납부), AccountingSettings(회계설정)

function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const memberSheet = ensureSheet(ss, 'Members', ['id', 'name', 'phone', 'position', 'photo', 'clubRole', 'status', 'statusDate', 'statusMemo']);
  const matchSheet = ensureSheet(ss, 'Matches', ['id', 'date', 'teamA', 'teamB', 'scoreA', 'scoreB', 'records', 'photo', 'category', 'venue', 'memo']);
  const txSheet = ensureSheet(ss, 'Transactions', ['id', 'voucherNo', 'date', 'type', 'category', 'description', 'amount', 'paymentMethod', 'counterparty', 'drafter', 'approver', 'status', 'memo', 'linkedMemberId', 'linkedMonth', 'receiptPhoto', 'createdAt']);
  const duesSheet = ensureSheet(ss, 'Dues', ['id', 'memberId', 'memberName', 'month', 'date', 'amount', 'paymentMethod', 'transactionId', 'memo', 'createdAt']);
  const settingsSheet = ensureSheet(ss, 'AccountingSettings', ['id', 'openingBalance', 'defaultDuesAmount', 'clubName', 'defaultDrafter', 'defaultApprover', 'bankInfo', 'updatedAt', 'authorizedUsers']);

  const members = getRowsData(memberSheet);
  const matches = getRowsData(matchSheet);
  const transactions = getRowsData(txSheet);
  const dues = getRowsData(duesSheet);
  const settingsRows = getRowsData(settingsSheet);
  const accountingSettings = settingsRows.length > 0 ? settingsRows[0] : {};

  return ContentService.createTextOutput(
    JSON.stringify({ members, matches, transactions, dues, accountingSettings })
  ).setMimeType(ContentService.MimeType.JSON);
}

function ensureSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (!headers) return sheet;
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  } else {
    const colCount = Math.max(sheet.getLastColumn(), headers.length);
    const row1 = sheet.getRange(1, 1, 1, colCount).getValues()[0];
    headers.forEach(function (h, idx) {
      if (!row1[idx] || String(row1[idx]).trim() === '') {
        sheet.getRange(1, idx + 1).setValue(h);
      }
    });
  }
  return sheet;
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const headerMap = {
    Members: ['id', 'name', 'phone', 'position', 'photo', 'clubRole'],
    Matches: ['id', 'date', 'teamA', 'teamB', 'scoreA', 'scoreB', 'records', 'photo', 'category', 'venue', 'memo'],
    Transactions: ['id', 'voucherNo', 'date', 'type', 'category', 'description', 'amount', 'paymentMethod', 'counterparty', 'drafter', 'approver', 'status', 'memo', 'linkedMemberId', 'linkedMonth', 'receiptPhoto', 'createdAt'],
    Dues: ['id', 'memberId', 'memberName', 'month', 'date', 'amount', 'paymentMethod', 'transactionId', 'memo', 'createdAt'],
    AccountingSettings: ['id', 'openingBalance', 'defaultDuesAmount', 'clubName', 'defaultDrafter', 'defaultApprover', 'bankInfo', 'updatedAt', 'authorizedUsers']
  };

  const sheet = headerMap[data.type]
    ? ensureSheet(ss, data.type, headerMap[data.type])
    : ss.getSheetByName(data.type);

  if (!sheet) return ContentService.createTextOutput("Sheet not found").setMimeType(ContentService.MimeType.TEXT);

  let rowData = data.row || [];
  const action = data.action || 'add';
  const id = data.id;

  // 사진 데이터 처리 (Google Drive 저장)
  if (data.type === 'Matches' && rowData[7] && String(rowData[7]).startsWith('data:image')) {
    rowData[7] = saveImageToDrive(rowData[7], 'match_' + id);
  } else if (data.type === 'Members' && rowData[4] && String(rowData[4]).startsWith('data:image')) {
    rowData[4] = saveImageToDrive(rowData[4], 'member_' + id);
  } else if (data.type === 'Transactions' && rowData[15] && String(rowData[15]).startsWith('data:image')) {
    rowData[15] = saveImageToDrive(rowData[15], 'receipt_' + id);
  }

  const sheetData = sheet.getDataRange().getValues();
  let rowIndex = -1;

  for (let i = 1; i < sheetData.length; i++) {
    if (sheetData[i][0].toString() === id.toString()) {
      rowIndex = i + 1;
      break;
    }
  }

  if (action === 'delete') {
    if (rowIndex > 0) sheet.deleteRow(rowIndex);
  } else if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return ContentService.createTextOutput("Success").setMimeType(ContentService.MimeType.TEXT);
}

function saveImageToDrive(base64Data, fileName) {
  try {
    if (!base64Data || typeof base64Data !== 'string' || !base64Data.includes(',')) {
      return base64Data;
    }

    const splitData = base64Data.split(',');
    if (splitData.length < 2) return base64Data;

    const header = splitData[0];
    const content = splitData[1];

    const mimeMatch = header.match(/data:(.*?);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

    const folderName = "BongHak_Photos";
    let folder;
    const folders = DriveApp.getFoldersByName(folderName);
    if (folders.hasNext()) {
      folder = folders.next();
    } else {
      folder = DriveApp.createFolder(folderName);
    }

    const bytes = Utilities.base64Decode(content);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);

    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return "https://drive.google.com/uc?export=view&id=" + file.getId();
  } catch (e) {
    return base64Data;
  }
}

function getRowsData(sheet) {
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  const rows = data.slice(1);
  return rows.map(row => {
    const obj = {};
    headers.forEach((header, i) => {
      obj[String(header).trim()] = row[i];
    });
    return obj;
  });
}
