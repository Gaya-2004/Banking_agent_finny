// Finny - AI Banking Agent
// Natural language processing and banking operations

// Helper variables for basic fallback responses
const fallbackName = "User";

// Intent patterns for NLU
const intents = {
  greeting: {
    patterns: ['hi', 'hello', 'hey', 'good morning', 'good afternoon', 'good evening', 'howdy'],
    responses: [
      `Hey there! 👋 I'm Finny, your personal banking assistant. How can I help you today?`,
      `Hello! Great to see you. What would you like to do with your finances today?`,
      `Hi there! 🌟 Ready to help with your banking needs. What's on your mind?`,
    ],
  },
  balance: {
    patterns: ['balance', 'how much', 'what is my balance', 'account balance', 'money do i have', 'funds'],
    handler: handleBalanceQuery,
  },
  transactions: {
    patterns: ['transactions', 'recent', 'history', 'spent', 'spending', 'purchases', 'payments made'],
    handler: handleTransactionsQuery,
  },
  transfer: {
    patterns: ['transfer', 'send money', 'pay', 'send', 'move money', 'wire'],
    handler: handleTransferQuery,
  },
  bills: {
    patterns: ['bills', 'upcoming', 'scheduled', 'due', 'payments due'],
    handler: handleBillsQuery,
  },
  budget: {
    patterns: ['budget', 'spending limit', 'how much spent', 'category', 'expenses'],
    handler: handleBudgetQuery,
  },
  beneficiary: {
    patterns: ['beneficiary', 'contacts', 'saved accounts', 'recipients', 'who can i send'],
    handler: handleBeneficiaryQuery,
  },
  help: {
    patterns: ['help', 'what can you do', 'commands', 'options', 'features'],
    responses: [
      `I can help you with:\n\n💰 **Check balances** - "What's my balance?"\n📊 **View transactions** - "Show recent transactions"\n💸 **Transfer money** - "Send $100 to Sarah"\n📅 **Bills & payments** - "What bills are due?"\n📈 **Budget tracking** - "How's my spending?"\n👥 **Manage contacts** - "Show my beneficiaries"\n\nJust ask naturally, and I'll take care of the rest! 🚀`,
    ],
  },
  thanks: {
    patterns: ['thank', 'thanks', 'appreciate', 'great job'],
    responses: [
      `You're welcome! Always happy to help! 😊`,
      `Anytime! That's what I'm here for! 🌟`,
      `My pleasure! Let me know if you need anything else!`,
    ],
  },
  goodbye: {
    patterns: ['bye', 'goodbye', 'see you', 'later', 'exit'],
    responses: [
      `Goodbye! Take care and happy banking! 👋`,
      `See you later! Your finances are in good hands! 💪`,
      `Bye for now! Come back anytime you need me! 🌟`,
    ],
  },
};

// Handler functions for different intents
function handleBalanceQuery(message) {
  return `📊 **Your Account Summary**\n\nI can fetch your balance if you connect me to the banking database! For now, your account data is secured.`;
}

function handleTransactionsQuery(message) {
  return `📜 **Recent Transactions**\n\nTransaction history is securely locked. To view your latest transactions, please check your full account dashboard!`;
}

function handleTransferQuery(message) {
  // Extract amount from message
  const amountMatch = message.match(/\$?(\d+(?:,\d{3})*(?:\.\d{2})?)/);
  const amount = amountMatch ? parseFloat(amountMatch[1].replace(',', '')) : null;

  if (amount) {
    return `💸 I can help you send $${amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}! Please use the secure Transfer section in your app to complete this transaction.`;
  } else {
    return `💸 I can help you transfer money! Just tell me:\n\n• **Amount** - How much do you want to send?\n• **Recipient** - Who should receive it?\n\nFor example: _"Send $100 to Sarah"_`;
  }
}

function handleBillsQuery(message) {
  return `📅 **Upcoming Bills & Payments**\n\nYou currently have no scheduled bills or payments due in the system.`;
}

function handleBudgetQuery(message) {
  return `📈 **Budget Overview**\n\nYour budgeting insights will appear here once you set up spending categories in your profile!`;
}

function handleBeneficiaryQuery(message) {
  return `👥 **Your Saved Contacts**\n\nYou haven't saved any beneficiaries yet. Head over to the Payments section to add your first contact!`;
}

// Helper function for progress bar
function getProgressBar(percentage) {
  const filled = Math.round(percentage / 10);
  const empty = 10 - filled;
  return '█'.repeat(Math.min(filled, 10)) + '░'.repeat(Math.max(empty, 0));
}

// Main agent function
export function processMessage(userMessage) {
  const message = userMessage.toLowerCase().trim();

  // Find matching intent
  for (const [intentName, intent] of Object.entries(intents)) {
    const matchesPattern = intent.patterns.some(pattern =>
      message.includes(pattern.toLowerCase())
    );

    if (matchesPattern) {
      if (intent.handler) {
        return intent.handler(message);
      } else if (intent.responses) {
        return intent.responses[Math.floor(Math.random() * intent.responses.length)];
      }
    }
  }

  // Default response if no intent matched
  return `I'm not quite sure what you mean. 🤔\n\nTry asking me about:\n• Your account balance\n• Recent transactions\n• Sending money\n• Upcoming bills\n• Budget tracking\n\nOr just say "help" to see all my features!`;
}

// Execute a confirmed transfer
export function executeTransfer(amount, beneficiary, fromAccount) {
  // In a real app, this would call an API

  return {
    success: true,
    message: `✅ **Transfer Initiated!**\n\n$${amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} is securely being sent to ${beneficiary.name}.\n\n**Reference:** TXN${Date.now().toString().slice(-8)}\n\n_Is there anything else I can help you with?_`,
    transaction: { id: Date.now().toString(), amount },
  };
}

// Get quick action suggestions
export function getQuickActions() {
  return [
    { id: 'balance', label: '💰 Check Balance', message: 'What is my balance?' },
    { id: 'transactions', label: '📜 Transactions', message: 'Show recent transactions' },
    { id: 'transfer', label: '💸 Send Money', message: 'I want to transfer money' },
    { id: 'bills', label: '📅 Bills', message: 'What bills are due?' },
  ];
}







