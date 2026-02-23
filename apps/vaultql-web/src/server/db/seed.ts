/**
 * VaultQL — Deterministic Seed Data Generator
 *
 * Generates realistic credit union data:
 * ~200 members, ~400 accounts, ~150 loans, ~2000 transactions
 */

import type Database from 'better-sqlite3';

const FIRST_NAMES = [
  'James', 'Mary', 'Robert', 'Patricia', 'John', 'Jennifer', 'Michael', 'Linda',
  'David', 'Elizabeth', 'William', 'Barbara', 'Richard', 'Susan', 'Joseph', 'Jessica',
  'Thomas', 'Sarah', 'Christopher', 'Karen', 'Charles', 'Lisa', 'Daniel', 'Nancy',
  'Matthew', 'Betty', 'Anthony', 'Margaret', 'Mark', 'Sandra', 'Donald', 'Ashley',
  'Steven', 'Dorothy', 'Paul', 'Kimberly', 'Andrew', 'Emily', 'Joshua', 'Donna',
  'Kenneth', 'Michelle', 'Kevin', 'Carol', 'Brian', 'Amanda', 'George', 'Melissa',
  'Timothy', 'Deborah', 'Ronald', 'Stephanie', 'Edward', 'Rebecca', 'Jason', 'Sharon',
  'Jeffrey', 'Laura', 'Ryan', 'Cynthia', 'Jacob', 'Kathleen', 'Gary', 'Amy',
  'Nicholas', 'Angela', 'Eric', 'Shirley', 'Jonathan', 'Anna', 'Stephen', 'Brenda',
  'Larry', 'Pamela', 'Justin', 'Emma', 'Scott', 'Nicole', 'Brandon', 'Helen',
  'Benjamin', 'Samantha', 'Samuel', 'Katherine', 'Raymond', 'Christine', 'Gregory', 'Debra',
  'Frank', 'Rachel', 'Alexander', 'Carolyn', 'Patrick', 'Janet', 'Jack', 'Catherine',
  'Dennis', 'Maria', 'Jerry', 'Heather',
];

const LAST_NAMES = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis',
  'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson',
  'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson',
  'White', 'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson', 'Walker',
  'Young', 'Allen', 'King', 'Wright', 'Scott', 'Torres', 'Nguyen', 'Hill', 'Flores',
  'Green', 'Adams', 'Nelson', 'Baker', 'Hall', 'Rivera', 'Campbell', 'Mitchell',
  'Carter', 'Roberts',
];

const STREETS = [
  'Main St', 'Oak Ave', 'Maple Dr', 'Cedar Ln', 'Elm St', 'Pine Rd',
  'Washington Blvd', 'Park Ave', 'Lake Dr', 'Hill Rd', 'River Way',
  'Forest Ln', 'Sunset Blvd', 'Spring St', 'Valley Rd',
];

const CITIES = [
  'Arlington', 'Fairfax', 'Alexandria', 'Reston', 'McLean', 'Vienna',
  'Falls Church', 'Herndon', 'Sterling', 'Ashburn', 'Manassas', 'Woodbridge',
];

const TX_DESCRIPTIONS: Record<string, string[]> = {
  deposit: [
    'Direct Deposit - Payroll', 'Mobile Check Deposit', 'ACH Transfer In',
    'Cash Deposit', 'Wire Transfer In', 'Dividend Payment',
  ],
  withdrawal: [
    'ATM Withdrawal', 'POS Purchase', 'Online Purchase', 'Debit Card',
    'Cash Withdrawal', 'Check #',
  ],
  transfer: [
    'Transfer to Savings', 'Transfer from Checking', 'Internal Transfer',
    'Transfer to Money Market',
  ],
  payment: [
    'Loan Payment - Auto', 'Loan Payment - Mortgage', 'Loan Payment - Personal',
    'Loan Payment - HELOC', 'Bill Pay - Utilities', 'Bill Pay - Insurance',
  ],
  fee: [
    'Monthly Service Fee', 'Overdraft Fee', 'Wire Transfer Fee',
    'ATM Surcharge', 'Paper Statement Fee',
  ],
};

// Simple deterministic PRNG (mulberry32)
function createRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function randFloat(rng: () => number, min: number, max: number, decimals = 2): number {
  return Number((rng() * (max - min) + min).toFixed(decimals));
}

function dateStr(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function randDate(rng: () => number, startYear: number, endYear: number): string {
  const year = randInt(rng, startYear, endYear);
  const month = randInt(rng, 1, 12);
  const day = randInt(rng, 1, 28);
  return dateStr(year, month, day);
}

export function seedDatabase(db: Database.Database): void {
  const rng = createRng(42);

  const insertMember = db.prepare(`
    INSERT INTO members (first_name, last_name, email, phone, ssn_last4, date_of_birth, membership_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAccount = db.prepare(`
    INSERT INTO accounts (member_id, account_type, balance, opened_date, status)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertLoan = db.prepare(`
    INSERT INTO loans (member_id, loan_type, original_amount, current_balance, interest_rate, term_months, originated_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertTransaction = db.prepare(`
    INSERT INTO transactions (account_id, transaction_date, type, amount, description, running_balance)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const MEMBER_COUNT = 200;
  const memberIds: number[] = [];
  const accountIds: number[] = [];

  // ── Members ──
  const insertMembers = db.transaction(() => {
    for (let i = 0; i < MEMBER_COUNT; i++) {
      const firstName = FIRST_NAMES[i % FIRST_NAMES.length];
      const lastName = LAST_NAMES[i % LAST_NAMES.length];
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i}@email.com`;
      const areaCode = pick(rng, ['703', '571', '202', '301']);
      const phone = `${areaCode}-${randInt(rng, 200, 999)}-${randInt(rng, 1000, 9999)}`;
      const ssn4 = String(randInt(rng, 1000, 9999));
      const dob = randDate(rng, 1955, 2000);
      const memberDate = randDate(rng, 2010, 2025);
      const status = rng() < 0.92 ? 'active' : rng() < 0.5 ? 'inactive' : 'suspended';
      const info = insertMember.run(firstName, lastName, email, phone, ssn4, dob, memberDate, status);
      memberIds.push(Number(info.lastInsertRowid));
    }
  });
  insertMembers();

  // ── Accounts (~2 per member = ~400) ──
  const ACCOUNT_TYPES = ['checking', 'savings', 'money_market', 'cd'] as const;
  const insertAccounts = db.transaction(() => {
    for (const memberId of memberIds) {
      // Every member gets checking + savings
      const checkBal = randFloat(rng, 200, 25000);
      const savBal = randFloat(rng, 100, 50000);
      const openDate = randDate(rng, 2010, 2024);

      let info = insertAccount.run(memberId, 'checking', checkBal, openDate, 'open');
      accountIds.push(Number(info.lastInsertRowid));

      info = insertAccount.run(memberId, 'savings', savBal, openDate, 'open');
      accountIds.push(Number(info.lastInsertRowid));

      // ~25% get a money market or CD
      if (rng() < 0.25) {
        const type = rng() < 0.5 ? 'money_market' : 'cd';
        const bal = randFloat(rng, 5000, 100000);
        info = insertAccount.run(memberId, type, bal, randDate(rng, 2015, 2024), 'open');
        accountIds.push(Number(info.lastInsertRowid));
      }
    }
  });
  insertAccounts();

  // ── Loans (~150) ──
  const LOAN_TYPES = ['auto', 'mortgage', 'personal', 'heloc'] as const;
  const LOAN_CONFIGS = {
    auto: { minAmt: 8000, maxAmt: 65000, minRate: 3.5, maxRate: 8.9, terms: [36, 48, 60, 72] },
    mortgage: { minAmt: 150000, maxAmt: 650000, minRate: 3.0, maxRate: 7.5, terms: [180, 240, 360] },
    personal: { minAmt: 1000, maxAmt: 25000, minRate: 6.0, maxRate: 18.0, terms: [12, 24, 36, 48] },
    heloc: { minAmt: 20000, maxAmt: 200000, minRate: 4.5, maxRate: 10.0, terms: [60, 120, 180] },
  };

  const insertLoans = db.transaction(() => {
    let loanCount = 0;
    for (const memberId of memberIds) {
      if (loanCount >= 150) break;
      if (rng() < 0.25) continue; // ~75% of members might have a loan
      const loanType = pick(rng, LOAN_TYPES);
      const cfg = LOAN_CONFIGS[loanType];
      const origAmt = randFloat(rng, cfg.minAmt, cfg.maxAmt, 0);
      const paidPct = randFloat(rng, 0.05, 0.85);
      const curBal = Math.round(origAmt * (1 - paidPct));
      const rate = randFloat(rng, cfg.minRate, cfg.maxRate, 2);
      const term = pick(rng, cfg.terms);
      const origDate = randDate(rng, 2018, 2025);
      const status = rng() < 0.85 ? 'active' : rng() < 0.6 ? 'paid_off' : rng() < 0.5 ? 'delinquent' : 'default';
      insertLoan.run(memberId, loanType, origAmt, curBal, rate, term, origDate, status);
      loanCount++;
    }
  });
  insertLoans();

  // ── Transactions (~2000 across all accounts) ──
  const TX_TYPES = ['deposit', 'withdrawal', 'transfer', 'payment', 'fee'] as const;
  const insertTransactions = db.transaction(() => {
    const txPerAccount = Math.ceil(2000 / accountIds.length);
    for (const accountId of accountIds) {
      let balance = randFloat(rng, 500, 10000);
      const count = randInt(rng, Math.max(1, txPerAccount - 2), txPerAccount + 2);
      for (let t = 0; t < count; t++) {
        const txType = pick(rng, TX_TYPES);
        let amount = 0;

        switch (txType) {
          case 'deposit':
            amount = randFloat(rng, 50, 5000);
            balance = Number((balance + amount).toFixed(2));
            break;
          case 'withdrawal':
            amount = randFloat(rng, 10, Math.min(2000, balance * 0.5));
            balance = Number((balance - amount).toFixed(2));
            break;
          case 'transfer':
            amount = randFloat(rng, 25, Math.min(3000, balance * 0.3));
            balance = Number((balance - amount).toFixed(2));
            break;
          case 'payment':
            amount = randFloat(rng, 100, 3000);
            balance = Number((balance - amount).toFixed(2));
            break;
          case 'fee':
            amount = randFloat(rng, 5, 35);
            balance = Number((balance - amount).toFixed(2));
            break;
        }

        const descs = TX_DESCRIPTIONS[txType];
        let desc = pick(rng, descs);
        if (desc === 'Check #') desc += randInt(rng, 1001, 9999);

        const txDate = randDate(rng, 2024, 2025);
        insertTransaction.run(accountId, txDate, txType, amount, desc, balance);
      }
    }
  });
  insertTransactions();
}
