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

  // ── BSA/AML Structuring Patterns ──
  // Injects 5 members with transaction patterns that BSA analysts look for.
  // These are hardcoded (not random) so the patterns are deterministic and
  // always surface in structuring detection queries.

  const insertBsaPatterns = db.transaction(() => {

    // -- Classic structuring: 3 members with 6-8 cash deposits just under $10K --

    const structuringMembers = [
      {
        first: 'Victor', last: 'Ramos',
        email: 'victor.ramos.bsa@email.com', phone: '703-555-0101', ssn4: '6201',
        dob: '1978-03-14', memberDate: '2019-06-10',
        deposits: [
          { date: '2025-10-03', amount: 9400 },
          { date: '2025-10-14', amount: 8800 },
          { date: '2025-10-28', amount: 9100 },
          { date: '2025-11-05', amount: 9700 },
          { date: '2025-11-19', amount: 8500 },
          { date: '2025-12-01', amount: 9900 },
          { date: '2025-12-12', amount: 8200 },
        ],
      },
      {
        first: 'Diana', last: 'Ortiz',
        email: 'diana.ortiz.bsa@email.com', phone: '571-555-0202', ssn4: '7342',
        dob: '1985-11-22', memberDate: '2020-01-15',
        deposits: [
          { date: '2025-10-07', amount: 9200 },
          { date: '2025-10-18', amount: 8600 },
          { date: '2025-10-31', amount: 9800 },
          { date: '2025-11-12', amount: 8900 },
          { date: '2025-11-25', amount: 9500 },
          { date: '2025-12-05', amount: 8100 },
          { date: '2025-12-18', amount: 9300 },
          { date: '2025-12-29', amount: 8700 },
        ],
      },
      {
        first: 'Marcus', last: 'Webb',
        email: 'marcus.webb.bsa@email.com', phone: '202-555-0303', ssn4: '4518',
        dob: '1991-07-09', memberDate: '2021-03-22',
        deposits: [
          { date: '2025-10-10', amount: 9600 },
          { date: '2025-10-22', amount: 8300 },
          { date: '2025-11-02', amount: 9900 },
          { date: '2025-11-15', amount: 8000 },
          { date: '2025-11-28', amount: 9400 },
          { date: '2025-12-09', amount: 8800 },
        ],
      },
    ];

    for (const m of structuringMembers) {
      const info = insertMember.run(
        m.first, m.last, m.email, m.phone, m.ssn4, m.dob, m.memberDate, 'active'
      );
      const memberId = Number(info.lastInsertRowid);

      const acctInfo = insertAccount.run(memberId, 'checking', 2500.00, m.memberDate, 'open');
      const acctId = Number(acctInfo.lastInsertRowid);

      let balance = 2500.00;
      for (const dep of m.deposits) {
        balance = Number((balance + dep.amount).toFixed(2));
        insertTransaction.run(acctId, dep.date, 'deposit', dep.amount, 'Cash Deposit', balance);
      }
    }

    // -- Rapid fund movement: 1 member with 15+ transactions in 14 days --

    const rapidInfo = insertMember.run(
      'Cassandra', 'Nile',
      'cassandra.nile.bsa@email.com', '301-555-0404', '9173',
      '1983-05-30', '2022-08-01', 'active'
    );
    const rapidMemberId = Number(rapidInfo.lastInsertRowid);
    const rapidAcctInfo = insertAccount.run(rapidMemberId, 'checking', 15000.00, '2022-08-01', 'open');
    const rapidAcctId = Number(rapidAcctInfo.lastInsertRowid);

    const rapidTxns: { date: string; type: 'deposit' | 'withdrawal'; amount: number; desc: string }[] = [
      { date: '2025-12-01', type: 'deposit',    amount: 4800,  desc: 'Cash Deposit' },
      { date: '2025-12-02', type: 'withdrawal',  amount: 4500,  desc: 'Wire Transfer Out' },
      { date: '2025-12-03', type: 'deposit',    amount: 6200,  desc: 'ACH Transfer In' },
      { date: '2025-12-04', type: 'withdrawal',  amount: 5900,  desc: 'Cash Withdrawal' },
      { date: '2025-12-05', type: 'deposit',    amount: 3700,  desc: 'Cash Deposit' },
      { date: '2025-12-06', type: 'deposit',    amount: 7100,  desc: 'Wire Transfer In' },
      { date: '2025-12-07', type: 'withdrawal',  amount: 6800,  desc: 'Cash Withdrawal' },
      { date: '2025-12-08', type: 'deposit',    amount: 5500,  desc: 'Cash Deposit' },
      { date: '2025-12-09', type: 'withdrawal',  amount: 5200,  desc: 'ATM Withdrawal' },
      { date: '2025-12-10', type: 'deposit',    amount: 8900,  desc: 'ACH Transfer In' },
      { date: '2025-12-10', type: 'withdrawal',  amount: 8600,  desc: 'Wire Transfer Out' },
      { date: '2025-12-11', type: 'deposit',    amount: 4300,  desc: 'Cash Deposit' },
      { date: '2025-12-12', type: 'withdrawal',  amount: 4100,  desc: 'Cash Withdrawal' },
      { date: '2025-12-13', type: 'deposit',    amount: 9500,  desc: 'Cash Deposit' },
      { date: '2025-12-14', type: 'withdrawal',  amount: 9200,  desc: 'Wire Transfer Out' },
      { date: '2025-12-14', type: 'deposit',    amount: 3200,  desc: 'Mobile Check Deposit' },
    ];

    let rapidBalance = 15000.00;
    for (const tx of rapidTxns) {
      if (tx.type === 'deposit') {
        rapidBalance = Number((rapidBalance + tx.amount).toFixed(2));
      } else {
        rapidBalance = Number((rapidBalance - tx.amount).toFixed(2));
      }
      insertTransaction.run(rapidAcctId, tx.date, tx.type, tx.amount, tx.desc, rapidBalance);
    }

    // -- Dormant reactivation: 1 member, opened 2015, zero activity until Jan 2026 --

    const dormantInfo = insertMember.run(
      'Franklin', 'Oster',
      'franklin.oster.bsa@email.com', '703-555-0505', '3087',
      '1970-12-05', '2015-02-18', 'active'
    );
    const dormantMemberId = Number(dormantInfo.lastInsertRowid);
    const dormantAcctInfo = insertAccount.run(dormantMemberId, 'checking', 340.00, '2015-02-18', 'open');
    const dormantAcctId = Number(dormantAcctInfo.lastInsertRowid);

    const dormantDeposits = [
      { date: '2026-01-06', amount: 9500 },
      { date: '2026-01-13', amount: 7800 },
      { date: '2026-01-20', amount: 8400 },
      { date: '2026-01-27', amount: 7000 },
    ];

    let dormantBalance = 340.00;
    for (const dep of dormantDeposits) {
      dormantBalance = Number((dormantBalance + dep.amount).toFixed(2));
      insertTransaction.run(dormantAcctId, dep.date, 'deposit', dep.amount, 'Cash Deposit', dormantBalance);
    }
  });
  insertBsaPatterns();
}
