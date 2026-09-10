const fs = require('fs');
const path = require('path');
const dir = 'c:/Users/Gayathri Kandakumar/Downloads/finny renewed/Banking_agent/frontend/src/screens';

const hooks = {
  'MyQRScreen.js': "useScreenNarration('QR Code center. You can show your QR code to receive money, or use the scanner to pay. What would you like to do?');",
  'StatementsScreen.js': "useScreenNarration('Bank statements. Please say the account and date range you want to view.');",
  'SendMoneyScreen.js': "useScreenNarration('Send money. Please provide the recipient details and amount using your voice or text input.');",
  'ApplyLoanScreen.js': "useScreenNarration('Apply for a loan. What type of loan are you looking for?');",
  'PayRechargeScreen.js': "useScreenNarration('Pay bills or recharge. What bill would you like to pay?');",
  'InvestmentsHubScreen.js': "useScreenNarration('Investments Hub. What kind of investment are you interested in?');",
  'InsuranceScreen.js': "useScreenNarration('Insurance. What type of insurance plan would you like to explore?');",
  'RequestMoneyScreen.js': "useScreenNarration('Request money. Who do you want to request money from, and how much?');",
  'MyCardsScreen.js': "useScreenNarration('My cards. Would you like to manage your debit or credit cards?');"
};

for (const [file, hook] of Object.entries(hooks)) {
  const p = path.join(dir, file);
  let c = fs.readFileSync(p, 'utf8');
  if(!c.includes('useScreenNarration')) {
    if (c.includes('import React')) {
      c = c.replace(/(import React.*?;\r?\n)/, "$1import useScreenNarration from '../hooks/useScreenNarration';\n");
    } else {
      c = "import useScreenNarration from '../hooks/useScreenNarration';\n" + c;
    }
    
    if (c.includes('const navigation = useNavigation();')) {
      c = c.replace(/(const navigation = useNavigation\(\);)/, `$1\n  ${hook}`);
    } else {
      c = c.replace(/(export default function .*?\(\) \{)/, `$1\n  ${hook}`);
    }
    fs.writeFileSync(p, c);
    console.log('Added to', file);
  }
}
