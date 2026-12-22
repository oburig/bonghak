/**
 * 구글 앱스 스크립트 (GAS) - 회계시스템 연동 포함 최종본
 *
 * 기능:
 * 1. Members / Matches 기존 기능 완벽 유지 (사진 Google Drive 저장)
 * 2. Transactions(수입지출결의서/금전출납부), Dues(회비납부), AccountingSettings(회계설정) 시트 자동 생성 및 연동
 * 3. 영수증 사진(Transactions P열) Google Drive 저장
 * 4. add / update / delete 액션 지원
 */

const SHEET_HEADERS = {
  Members: ['id', 'name', 'phone', 'position', 'photo', 'clubRole', 'status', 'statusDate', 'statusMemo'],
  Matches: ['id', 'date', 'teamA', 'teamB', 'scoreA', 'scoreB', 'records', 'photo', 'category', 'venue', 'memo'],
  Transactions: ['id', 'voucherNo', 'date', 'type', 'category', 'description', 'amount', 'paymentMethod', 'counterparty', 'drafter', 'approver', 'status', 'memo', 'linkedMemberId', 'linkedMonth', 'receiptPhoto', 'createdAt'],
  Dues: ['id', 'memberId', 'memberName', 'month', 'date', 'amount', 'paymentMethod', 'transactionId', 'memo', 'createdAt'],
  AccountingSettings: ['id', 'openingBalance', 'defaultDuesAmount', 'clubName', 'defaultDrafter', 'defaultApprover', 'bankInfo', 'updatedAt', 'authorizedUsers']
};

function ensureSheet(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  const headers = SHEET_HEADERS[name];
  if (!headers) return sheet;
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  } else {
    const colCount = Math.max(sheet.getLastColumn(), headers.length);
    const row1 = sheet.getRange(1, 1, 1, colCount).getValues()[0];
    headers.forEach(function (h, idx) {
      if (!row1[idx] || row1[idx].toString().trim() === '') {
        sheet.getRange(1, idx + 1).setValue(h);
      }
    });
  }
  return sheet;
}

function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const memberSheet = ensureSheet(ss, 'Members');
  const matchSheet = ensureSheet(ss, 'Matches');
  const txSheet = ensureSheet(ss, 'Transactions');
  const duesSheet = ensureSheet(ss, 'Dues');
  const settingsSheet = ensureSheet(ss, 'AccountingSettings');

  const members = getRowsData(memberSheet);
  const matches = getRowsData(matchSheet);
  const transactions = getRowsData(txSheet);
  const dues = getRowsData(duesSheet);
  const settingsRows = getRowsData(settingsSheet);

  const result = {
    members: members,
    matches: matches,
    transactions: transactions,
    dues: dues,
    accountingSettings: settingsRows.length > 0 ? settingsRows[0] : {}
  };

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = SHEET_HEADERS[data.type] ? ensureSheet(ss, data.type) : ss.getSheetByName(data.type);

    if (!sheet) throw new Error("시트를 찾을 수 없습니다: " + data.type);

    let rowData = data.row || [];
    const action = data.action || 'add';
    const id = data.id;

    // 사진 처리 로직 (Matches H열, Members E열, Transactions P열)
    if (data.type === 'Matches' && rowData[7] && rowData[7].toString().indexOf('data:image') === 0) {
      rowData[7] = saveImageToDrive(rowData[7], "Match_" + id);
    }
    if (data.type === 'Members' && rowData[4] && rowData[4].toString().indexOf('data:image') === 0) {
      rowData[4] = saveImageToDrive(rowData[4], "Member_" + id);
    }
    if (data.type === 'Transactions' && rowData[15] && rowData[15].toString().indexOf('data:image') === 0) {
      rowData[15] = saveImageToDrive(rowData[15], "Receipt_" + id);
    }

    const sheetData = sheet.getDataRange().getValues();
    let rowIndex = -1;

    for (let i = 1; i < sheetData.length; i++) {
      if (sheetData[i][0] == id) {
        rowIndex = i + 1;
        break;
      }
    }

    if (action === 'add' || (action === 'update' && rowIndex === -1)) {
      if (rowData.length > 0) sheet.appendRow(rowData);
    } else if (action === 'update' && rowIndex !== -1) {
      sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
    } else if (action === 'delete' && rowIndex !== -1) {
      sheet.deleteRow(rowIndex);
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'success', id: id }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function saveImageToDrive(base64Data, fileName) {
  try {
    const splitData = base64Data.split(',');
    const contentType = splitData[0].match(/:(.*?);/)[1];
    const byteData = Utilities.base64Decode(splitData[1]);
    const blob = Utilities.newBlob(byteData, contentType, fileName);

    const folderName = "BongHak_Photos";
    let folder;
    const folders = DriveApp.getFoldersByName(folderName);
    if (folders.hasNext()) {
      folder = folders.next();
    } else {
      folder = DriveApp.createFolder(folderName);
    }

    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return "https://drive.google.com/uc?export=view&id=" + file.getId();
  } catch (e) {
    return base64Data;
  }
}

function getRowsData(sheet) {
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];

  const headers = data[0];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = {};
    for (let j = 0; j < headers.length; j++) {
      let key = headers[j].toString().trim();

      if (key.toLowerCase() === 'teama') key = 'teamA';
      if (key.toLowerCase() === 'teamb') key = 'teamB';
      if (key.toLowerCase() === 'scorea') key = 'scoreA';
      if (key.toLowerCase() === 'scoreb') key = 'scoreB';
      if (key.toLowerCase() === 'clubrole') key = 'clubRole';

      let value = data[i][j];

      if (typeof value === 'string' && (value.indexOf('[') === 0 || value.indexOf('{') === 0)) {
        try {
          value = JSON.parse(value);
        } catch (e) {}
      }
      row[key] = value;
    }
    rows.push(row);
  }
  return rows;
}
