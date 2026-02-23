# Few-Shot NL-to-SQL Examples for Episys Schema

> **PRD Sections Amended**: 4.3 (Prompt Engineering Pipeline), 5.2 (Query Accuracy)
>
> **Schema Reference**: `synthetic-episys-schema.md`
>
> **Total Examples**: 85 across 10 intent domains

---

## Format

Each example follows SQLCoder's expected prompt-completion format:

```
-- Question: {natural language question}
-- SQL:
{SQL query}
```

Examples are grouped by intent domain. During inference, the Schema Adapter selects 3-5 examples matching the classified intent.

---

## 1. Member Lookup (10 examples)

```sql
-- Question: Look up member 12345's contact information
-- SQL:
SELECT n.FIRST, n.LAST, n.STREET, n.CITY, n.STATE, n.ZIPCODE, n.HOMEPHONE, n.EMAILADDRESS
FROM NAME n
WHERE n.ACCOUNTNUMBER = '0000012345' AND n.NAMETYPE = 0;
```

```sql
-- Question: Find all members with last name Rodriguez
-- SQL:
SELECT a.ACCOUNTNUMBER, n.FIRST, n.LAST, n.HOMEPHONE, n.EMAILADDRESS
FROM ACCOUNT a
JOIN NAME n ON a.ACCOUNTNUMBER = n.ACCOUNTNUMBER AND n.NAMETYPE = 0
WHERE n.LAST = 'RODRIGUEZ' AND a.MBRSTATUSCODE = 0;
```

```sql
-- Question: Show me the joint owners on account 67890
-- SQL:
SELECT n.FIRST, n.LAST, n.SSN, n.BIRTHDATE
FROM NAME n
WHERE n.ACCOUNTNUMBER = '0000067890' AND n.NAMETYPE = 1;
```

```sql
-- Question: How many active members does the credit union have?
-- SQL:
SELECT COUNT(*) AS active_member_count
FROM ACCOUNT
WHERE MBRSTATUSCODE = 0 AND CLOSEDATE IS NULL;
```

```sql
-- Question: Which members opened accounts in January 2025?
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, a.OPENDATE, a.BRANCHID
FROM ACCOUNT a
WHERE a.OPENDATE >= '2025-01-01' AND a.OPENDATE < '2025-02-01'
AND a.MBRSTATUSCODE = 0
ORDER BY a.OPENDATE;
```

```sql
-- Question: Find members with expired government IDs
-- SQL:
SELECT a.ACCOUNTNUMBER, n.FIRST, n.LAST, n.IDTYPE, n.IDEXPDATE
FROM ACCOUNT a
JOIN NAME n ON a.ACCOUNTNUMBER = n.ACCOUNTNUMBER AND n.NAMETYPE = 0
WHERE n.IDEXPDATE < DATE('now') AND a.MBRSTATUSCODE = 0;
```

```sql
-- Question: List all beneficiaries for member 11111
-- SQL:
SELECT n.FIRST, n.LAST, n.BIRTHDATE, n.SSN
FROM NAME n
WHERE n.ACCOUNTNUMBER = '0000011111' AND n.NAMETYPE = 2;
```

```sql
-- Question: Show accounts opened at branch 3
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, a.OPENDATE
FROM ACCOUNT a
WHERE a.BRANCHID = 3 AND a.MBRSTATUSCODE = 0
ORDER BY a.OPENDATE DESC;
```

```sql
-- Question: Which members have a warning code set?
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, a.WARNINGCODE01, a.WARNINGCODE02
FROM ACCOUNT a
WHERE (a.WARNINGCODE01 != 0 OR a.WARNINGCODE02 != 0)
AND a.MBRSTATUSCODE = 0;
```

```sql
-- Question: How many members are in each household?
-- SQL:
SELECT h.HOUSEHOLDID, h.HOUSEHOLDNAME, COUNT(a.ACCOUNTNUMBER) AS member_count
FROM HOUSEHOLD h
JOIN ACCOUNT a ON h.HOUSEHOLDID = a.HOUSEHOLDID
WHERE a.MBRSTATUSCODE = 0
GROUP BY h.HOUSEHOLDID, h.HOUSEHOLDNAME
ORDER BY member_count DESC;
```

---

## 2. Deposit Inquiry (12 examples)

```sql
-- Question: What is member 12345's checking balance?
-- SQL:
SELECT s.SHAREID, s.SHAREDESCRIPTION, s.BALANCE, s.AVAILABLEBALANCE
FROM SHARE s
WHERE s.ACCOUNTNUMBER = '0000012345' AND s.SHARETYPE = 1;
```

```sql
-- Question: Show all share accounts for member 67890
-- SQL:
SELECT s.SHAREID, s.SHARETYPE, s.SHAREDESCRIPTION, s.BALANCE, s.AVAILABLEBALANCE, s.DIVRATE
FROM SHARE s
WHERE s.ACCOUNTNUMBER = '0000067890' AND s.CLOSEDATE IS NULL
ORDER BY s.SHAREID;
```

```sql
-- Question: What CDs are maturing in the next 30 days?
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, s.SHAREID, s.BALANCE, s.DIVRATE, s.MATURITYDATE
FROM SHARE s
JOIN ACCOUNT a ON s.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE s.SHARETYPE = 2
AND s.MATURITYDATE BETWEEN DATE('now') AND DATE('now', '+30 days')
AND s.CLOSEDATE IS NULL
ORDER BY s.MATURITYDATE;
```

```sql
-- Question: What is the total deposits across all members?
-- SQL:
SELECT SUM(s.BALANCE) AS total_deposits
FROM SHARE s
WHERE s.CLOSEDATE IS NULL;
```

```sql
-- Question: Show the top 10 members by total deposit balance
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, SUM(s.BALANCE) AS total_deposits
FROM ACCOUNT a
JOIN SHARE s ON a.ACCOUNTNUMBER = s.ACCOUNTNUMBER
WHERE s.CLOSEDATE IS NULL AND a.MBRSTATUSCODE = 0
GROUP BY a.ACCOUNTNUMBER, a.SHORTNAME
ORDER BY total_deposits DESC
LIMIT 10;
```

```sql
-- Question: How much in dividends did we pay out this year?
-- SQL:
SELECT SUM(s.DIVYTD) AS total_dividends_ytd
FROM SHARE s
WHERE s.CLOSEDATE IS NULL;
```

```sql
-- Question: Show all money market accounts with balances over $100,000
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, s.SHAREID, s.BALANCE, s.DIVRATE
FROM SHARE s
JOIN ACCOUNT a ON s.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE s.SHARETYPE = 4 AND s.BALANCE > 100000 AND s.CLOSEDATE IS NULL
ORDER BY s.BALANCE DESC;
```

```sql
-- Question: What is the average savings balance per member?
-- SQL:
SELECT AVG(s.BALANCE) AS avg_savings_balance
FROM SHARE s
WHERE s.SHARETYPE = 0 AND s.CLOSEDATE IS NULL;
```

```sql
-- Question: How many IRA accounts do we have and what is the total balance?
-- SQL:
SELECT COUNT(*) AS ira_count, SUM(s.BALANCE) AS total_ira_balance
FROM SHARE s
WHERE s.SHARETYPE = 3 AND s.CLOSEDATE IS NULL;
```

```sql
-- Question: Which checking accounts have had Reg D violations?
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, s.SHAREID, s.REGULATIONDCOUNT, s.REGULATIONDLIMIT
FROM SHARE s
JOIN ACCOUNT a ON s.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE s.SHARETYPE = 1 AND s.REGULATIONDCOUNT > s.REGULATIONDLIMIT
AND s.CLOSEDATE IS NULL;
```

```sql
-- Question: What are the current CD rates by term?
-- SQL:
SELECT s.TERMFREQUENCY AS term_months, AVG(s.DIVRATE) AS avg_rate,
       MIN(s.DIVRATE) AS min_rate, MAX(s.DIVRATE) AS max_rate,
       COUNT(*) AS cd_count
FROM SHARE s
WHERE s.SHARETYPE = 2 AND s.CLOSEDATE IS NULL
GROUP BY s.TERMFREQUENCY
ORDER BY s.TERMFREQUENCY;
```

```sql
-- Question: Show deposit accounts with balances below the required minimum
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, s.SHAREID, s.SHAREDESCRIPTION,
       s.BALANCE, s.MINAMOUNT
FROM SHARE s
JOIN ACCOUNT a ON s.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE s.BALANCE < s.MINAMOUNT AND s.MINAMOUNT > 0 AND s.CLOSEDATE IS NULL
ORDER BY (s.MINAMOUNT - s.BALANCE) DESC;
```

---

## 3. Loan Status (10 examples)

```sql
-- Question: What loans does member 12345 have?
-- SQL:
SELECT l.LOANID, l.LOANTYPE, l.LOANDESCRIPTION, l.BALANCE, l.INTERESTRATE,
       l.PAYMENTAMOUNT, l.DUEDATE
FROM LOAN l
WHERE l.ACCOUNTNUMBER = '0000012345' AND l.CLOSEDATE IS NULL
ORDER BY l.LOANID;
```

```sql
-- Question: Show all loans that are more than 60 days past due
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, l.LOANID, l.LOANDESCRIPTION, l.BALANCE,
       l.PASTDUEAMOUNT, l.DELINQUENTDATE
FROM LOAN l
JOIN ACCOUNT a ON l.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE l.DELINQUENTDATE IS NOT NULL
AND l.DELINQUENTDATE < DATE('now', '-60 days')
AND l.CLOSEDATE IS NULL
ORDER BY l.PASTDUEAMOUNT DESC;
```

```sql
-- Question: What is our total outstanding loan balance?
-- SQL:
SELECT SUM(l.BALANCE) AS total_loan_balance
FROM LOAN l
WHERE l.CLOSEDATE IS NULL;
```

```sql
-- Question: List all auto loans with rates above 7%
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, l.LOANID, l.BALANCE, l.INTERESTRATE,
       l.PAYMENTAMOUNT, l.MATURITYDATE
FROM LOAN l
JOIN ACCOUNT a ON l.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE l.LOANTYPE = 0 AND l.INTERESTRATE > 7.0 AND l.CLOSEDATE IS NULL
ORDER BY l.INTERESTRATE DESC;
```

```sql
-- Question: Show delinquency by loan type
-- SQL:
SELECT l.LOANTYPE,
       COUNT(*) AS delinquent_count,
       SUM(l.PASTDUEAMOUNT) AS total_past_due,
       SUM(l.BALANCE) AS total_balance
FROM LOAN l
WHERE l.PASTDUEAMOUNT > 0 AND l.CLOSEDATE IS NULL
GROUP BY l.LOANTYPE
ORDER BY total_past_due DESC;
```

```sql
-- Question: Which loans are maturing in the next 90 days?
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, l.LOANID, l.LOANDESCRIPTION,
       l.BALANCE, l.MATURITYDATE
FROM LOAN l
JOIN ACCOUNT a ON l.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE l.MATURITYDATE BETWEEN DATE('now') AND DATE('now', '+90 days')
AND l.CLOSEDATE IS NULL
ORDER BY l.MATURITYDATE;
```

```sql
-- Question: What loans were charged off this year?
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, l.LOANID, l.LOANDESCRIPTION,
       l.CHARGEOFFAMOUNT, l.CHARGEOFFDATE, l.CHARGEOFFTYPE
FROM LOAN l
JOIN ACCOUNT a ON l.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE l.CHARGEOFFDATE >= DATE('now', 'start of year')
ORDER BY l.CHARGEOFFAMOUNT DESC;
```

```sql
-- Question: Show loan officer performance by total portfolio balance
-- SQL:
SELECT l.LOANOFFICER, COUNT(*) AS loan_count,
       SUM(l.BALANCE) AS portfolio_balance,
       SUM(l.PASTDUEAMOUNT) AS total_past_due
FROM LOAN l
WHERE l.CLOSEDATE IS NULL
GROUP BY l.LOANOFFICER
ORDER BY portfolio_balance DESC;
```

```sql
-- Question: What is member 67890's next loan payment due?
-- SQL:
SELECT l.LOANID, l.LOANDESCRIPTION, l.PAYMENTAMOUNT, l.DUEDATE, l.PAYMENTDUE
FROM LOAN l
WHERE l.ACCOUNTNUMBER = '0000067890' AND l.CLOSEDATE IS NULL
ORDER BY l.DUEDATE;
```

```sql
-- Question: How many variable rate loans do we have?
-- SQL:
SELECT COUNT(*) AS variable_rate_count, SUM(l.BALANCE) AS total_balance,
       AVG(l.INTERESTRATE) AS avg_rate
FROM LOAN l
WHERE l.RATETYPE = 1 AND l.CLOSEDATE IS NULL;
```

---

## 4. Transaction Search (10 examples)

```sql
-- Question: Show the last 20 transactions on member 12345's checking account
-- SQL:
SELECT st.POSTDATE, st.TRANSCODE, st.TRANSDESCRIPTION, st.AMOUNT, st.NEWBALANCE
FROM SHARE_TRANSACTION st
WHERE st.ACCOUNTNUMBER = '0000012345' AND st.SHAREID = '0000'
ORDER BY st.SEQUENCENUMBER DESC
LIMIT 20;
```

```sql
-- Question: Show all wire transfers over $10,000 in the last 30 days
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, st.POSTDATE, st.AMOUNT,
       st.TRANSDESCRIPTION, st.TRACERNUMBER
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.TRANSCODE IN (19, 20) AND ABS(st.AMOUNT) > 10000
AND st.POSTDATE >= DATE('now', '-30 days')
ORDER BY st.POSTDATE DESC;
```

```sql
-- Question: Find all ACH deposits for member 54321 this month
-- SQL:
SELECT st.POSTDATE, st.AMOUNT, st.TRANSDESCRIPTION, st.SHAREID
FROM SHARE_TRANSACTION st
WHERE st.ACCOUNTNUMBER = '0000054321' AND st.TRANSCODE = 14
AND st.POSTDATE >= DATE('now', 'start of month')
ORDER BY st.POSTDATE DESC;
```

```sql
-- Question: How many ATM withdrawals happened at branch 5 today?
-- SQL:
SELECT COUNT(*) AS atm_withdrawal_count, SUM(ABS(st.AMOUNT)) AS total_withdrawn
FROM SHARE_TRANSACTION st
WHERE st.TRANSCODE = 17 AND st.BRANCH = 5 AND st.POSTDATE = DATE('now');
```

```sql
-- Question: Show all voided transactions in the last 7 days
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, st.POSTDATE, st.TRANSCODE,
       st.TRANSDESCRIPTION, st.AMOUNT, st.USERID
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.VOIDFLAG = 1 AND st.POSTDATE >= DATE('now', '-7 days')
ORDER BY st.POSTDATE DESC;
```

```sql
-- Question: What is the daily deposit volume for the past week?
-- SQL:
SELECT st.POSTDATE, COUNT(*) AS deposit_count, SUM(st.AMOUNT) AS total_deposits
FROM SHARE_TRANSACTION st
WHERE st.TRANSCODE = 10 AND st.POSTDATE >= DATE('now', '-7 days')
GROUP BY st.POSTDATE
ORDER BY st.POSTDATE;
```

```sql
-- Question: Show checks paid over $5,000 for member 67890
-- SQL:
SELECT st.POSTDATE, st.CHECKNUM, st.AMOUNT, st.NEWBALANCE
FROM SHARE_TRANSACTION st
WHERE st.ACCOUNTNUMBER = '0000067890' AND st.TRANSCODE = 25
AND ABS(st.AMOUNT) > 5000
ORDER BY st.POSTDATE DESC;
```

```sql
-- Question: List all NSF fees charged this month
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, st.POSTDATE, st.AMOUNT, st.SHAREID
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.TRANSCODE = 40 AND st.POSTDATE >= DATE('now', 'start of month')
ORDER BY st.POSTDATE DESC;
```

```sql
-- Question: Show total fee income by fee type this quarter
-- SQL:
SELECT st.TRANSCODE,
       CASE st.TRANSCODE
           WHEN 22 THEN 'Service Fee'
           WHEN 40 THEN 'NSF Fee'
           WHEN 42 THEN 'Courtesy Pay Fee'
       END AS fee_type,
       COUNT(*) AS fee_count,
       SUM(ABS(st.AMOUNT)) AS total_fees
FROM SHARE_TRANSACTION st
WHERE st.TRANSCODE IN (22, 40, 42)
AND st.POSTDATE >= DATE('now', 'start of month', '-2 months', 'start of month')
GROUP BY st.TRANSCODE
ORDER BY total_fees DESC;
```

```sql
-- Question: Show all transactions by teller 1042 today
-- SQL:
SELECT st.ACCOUNTNUMBER, st.SHAREID, st.TRANSCODE, st.TRANSDESCRIPTION,
       st.AMOUNT, st.POSTDATE
FROM SHARE_TRANSACTION st
WHERE st.USERID = 1042 AND st.POSTDATE = DATE('now')
ORDER BY st.SEQUENCENUMBER;
```

---

## 5. Loan Transaction History (5 examples)

```sql
-- Question: Show all payments on member 12345's loan 0001
-- SQL:
SELECT lt.POSTDATE, lt.AMOUNT, lt.PRINCIPALAMOUNT, lt.INTERESTAMOUNT,
       lt.ESCROWAMOUNT, lt.NEWBALANCE
FROM LOAN_TRANSACTION lt
WHERE lt.ACCOUNTNUMBER = '0000012345' AND lt.LOANID = '0001'
AND lt.TRANSCODE = 30
ORDER BY lt.POSTDATE DESC;
```

```sql
-- Question: How much loan interest income did we earn this month?
-- SQL:
SELECT SUM(lt.INTERESTAMOUNT) AS total_interest_income
FROM LOAN_TRANSACTION lt
WHERE lt.TRANSCODE = 30 AND lt.POSTDATE >= DATE('now', 'start of month');
```

```sql
-- Question: Show all loan disbursements in the last 30 days
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, lt.LOANID, lt.POSTDATE, lt.AMOUNT
FROM LOAN_TRANSACTION lt
JOIN ACCOUNT a ON lt.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE lt.TRANSCODE = 31 AND lt.POSTDATE >= DATE('now', '-30 days')
ORDER BY lt.AMOUNT DESC;
```

```sql
-- Question: Show late fees charged on all loans this year
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, lt.LOANID, lt.POSTDATE, lt.LATEFEEAMOUNT
FROM LOAN_TRANSACTION lt
JOIN ACCOUNT a ON lt.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE lt.TRANSCODE = 32 AND lt.POSTDATE >= DATE('now', 'start of year')
ORDER BY lt.POSTDATE DESC;
```

```sql
-- Question: Show loan payoffs this quarter
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, lt.LOANID, lt.POSTDATE, lt.AMOUNT
FROM LOAN_TRANSACTION lt
JOIN ACCOUNT a ON lt.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE lt.TRANSCODE = 34
AND lt.POSTDATE >= DATE('now', 'start of month', '-2 months', 'start of month')
ORDER BY lt.POSTDATE DESC;
```

---

## 6. BSA/AML Patterns (12 examples)

```sql
-- Question: Show all cash deposits over $10,000 in the last 30 days
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, st.POSTDATE, st.AMOUNT, st.SHAREID, st.BRANCH
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.TRANSCODE = 10 AND st.SOURCECODE = 0
AND st.AMOUNT > 10000 AND st.POSTDATE >= DATE('now', '-30 days')
ORDER BY st.AMOUNT DESC;
```

```sql
-- Question: Find potential structuring -- members with multiple cash deposits between $3,000 and $10,000 in the same week
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME,
       COUNT(*) AS deposit_count,
       SUM(st.AMOUNT) AS total_deposited,
       MIN(st.POSTDATE) AS first_deposit,
       MAX(st.POSTDATE) AS last_deposit
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.TRANSCODE = 10 AND st.SOURCECODE = 0
AND st.AMOUNT BETWEEN 3000 AND 10000
AND st.POSTDATE >= DATE('now', '-7 days')
GROUP BY a.ACCOUNTNUMBER, a.SHORTNAME
HAVING COUNT(*) >= 3
ORDER BY total_deposited DESC;
```

```sql
-- Question: Show members with rapid in-and-out activity -- large deposits followed by wire transfers within 48 hours
-- SQL:
SELECT dep.ACCOUNTNUMBER, a.SHORTNAME,
       dep.POSTDATE AS deposit_date, dep.AMOUNT AS deposit_amount,
       wire.POSTDATE AS wire_date, wire.AMOUNT AS wire_amount
FROM SHARE_TRANSACTION dep
JOIN SHARE_TRANSACTION wire
    ON dep.ACCOUNTNUMBER = wire.ACCOUNTNUMBER
    AND wire.TRANSCODE = 20
    AND wire.POSTDATE BETWEEN dep.POSTDATE AND DATE(dep.POSTDATE, '+2 days')
JOIN ACCOUNT a ON dep.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE dep.TRANSCODE = 10 AND dep.AMOUNT > 5000
AND dep.POSTDATE >= DATE('now', '-30 days')
ORDER BY dep.AMOUNT DESC;
```

```sql
-- Question: Which members have BSA tracking records?
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, t.TRACKINGDATE,
       t.TRACKINGUSERCHAR01 AS bsa_note, t.TRACKINGUSERCODE01 AS bsa_status
FROM TRACKING t
JOIN ACCOUNT a ON t.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE t.TRACKINGTYPE = 10
ORDER BY t.TRACKINGDATE DESC;
```

```sql
-- Question: List all cash transactions over $3,000 for member 12345 in the last 90 days
-- SQL:
SELECT st.POSTDATE, st.TRANSCODE, st.TRANSDESCRIPTION, st.AMOUNT,
       st.SHAREID, st.BRANCH
FROM SHARE_TRANSACTION st
WHERE st.ACCOUNTNUMBER = '0000012345'
AND st.SOURCECODE = 0
AND ABS(st.AMOUNT) > 3000
AND st.POSTDATE >= DATE('now', '-90 days')
ORDER BY st.POSTDATE DESC;
```

```sql
-- Question: Find members who received wires from multiple different sources in one month
-- SQL:
SELECT st.ACCOUNTNUMBER, a.SHORTNAME,
       COUNT(DISTINCT st.TRACERNUMBER) AS unique_wire_sources,
       SUM(st.AMOUNT) AS total_wire_amount
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.TRANSCODE = 19
AND st.POSTDATE >= DATE('now', 'start of month')
GROUP BY st.ACCOUNTNUMBER, a.SHORTNAME
HAVING COUNT(DISTINCT st.TRACERNUMBER) >= 3
ORDER BY total_wire_amount DESC;
```

```sql
-- Question: Show high-frequency ATM withdrawal patterns -- more than 5 ATM withdrawals per day
-- SQL:
SELECT st.ACCOUNTNUMBER, a.SHORTNAME, st.POSTDATE,
       COUNT(*) AS withdrawal_count,
       SUM(ABS(st.AMOUNT)) AS total_withdrawn
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.TRANSCODE = 17 AND st.POSTDATE >= DATE('now', '-30 days')
GROUP BY st.ACCOUNTNUMBER, a.SHORTNAME, st.POSTDATE
HAVING COUNT(*) > 5
ORDER BY withdrawal_count DESC;
```

```sql
-- Question: Find accounts with dormancy followed by sudden large activity
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, a.LASTTRANDATE,
       recent.txn_count, recent.total_amount
FROM ACCOUNT a
JOIN (
    SELECT ACCOUNTNUMBER, COUNT(*) AS txn_count, SUM(ABS(AMOUNT)) AS total_amount
    FROM SHARE_TRANSACTION
    WHERE POSTDATE >= DATE('now', '-7 days')
    GROUP BY ACCOUNTNUMBER
    HAVING SUM(ABS(AMOUNT)) > 10000
) recent ON a.ACCOUNTNUMBER = recent.ACCOUNTNUMBER
WHERE a.LASTTRANDATE < DATE('now', '-180 days')
ORDER BY recent.total_amount DESC;
```

```sql
-- Question: What is the total CTR-reportable cash activity for today?
-- SQL:
SELECT st.ACCOUNTNUMBER, a.SHORTNAME,
       SUM(CASE WHEN st.AMOUNT > 0 THEN st.AMOUNT ELSE 0 END) AS cash_in,
       SUM(CASE WHEN st.AMOUNT < 0 THEN ABS(st.AMOUNT) ELSE 0 END) AS cash_out,
       SUM(ABS(st.AMOUNT)) AS total_cash
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.SOURCECODE = 0 AND st.POSTDATE = DATE('now')
GROUP BY st.ACCOUNTNUMBER, a.SHORTNAME
HAVING SUM(ABS(st.AMOUNT)) > 10000
ORDER BY total_cash DESC;
```

```sql
-- Question: Show all wire transfers to or from the same member in the last 60 days
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, st.POSTDATE, st.TRANSCODE,
       CASE st.TRANSCODE WHEN 19 THEN 'Incoming' WHEN 20 THEN 'Outgoing' END AS direction,
       st.AMOUNT, st.TRACERNUMBER
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.TRANSCODE IN (19, 20) AND st.POSTDATE >= DATE('now', '-60 days')
ORDER BY st.ACCOUNTNUMBER, st.POSTDATE;
```

```sql
-- Question: Find members with accounts at multiple branches who make cash transactions at different branches
-- SQL:
SELECT st.ACCOUNTNUMBER, a.SHORTNAME,
       COUNT(DISTINCT st.BRANCH) AS branches_used,
       COUNT(*) AS cash_txn_count,
       SUM(ABS(st.AMOUNT)) AS total_cash
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.SOURCECODE = 0 AND st.POSTDATE >= DATE('now', '-30 days')
GROUP BY st.ACCOUNTNUMBER, a.SHORTNAME
HAVING COUNT(DISTINCT st.BRANCH) >= 3
ORDER BY total_cash DESC;
```

```sql
-- Question: Identify round-dollar cash deposits that could indicate structuring
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, st.POSTDATE, st.AMOUNT, st.BRANCH
FROM SHARE_TRANSACTION st
JOIN ACCOUNT a ON st.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE st.TRANSCODE = 10 AND st.SOURCECODE = 0
AND st.AMOUNT = CAST(st.AMOUNT AS INTEGER)
AND st.AMOUNT >= 2000 AND st.AMOUNT < 10000
AND st.POSTDATE >= DATE('now', '-30 days')
ORDER BY st.ACCOUNTNUMBER, st.POSTDATE;
```

---

## 7. Regulatory Reporting (8 examples)

```sql
-- Question: What is our total delinquent loan balance?
-- SQL:
SELECT SUM(l.DELINQUENTAMOUNT) AS total_delinquent,
       COUNT(*) AS delinquent_loan_count
FROM LOAN l
WHERE l.DELINQUENTAMOUNT > 0 AND l.CLOSEDATE IS NULL;
```

```sql
-- Question: Show delinquency aging -- 30, 60, 90, 180+ days
-- SQL:
SELECT
    SUM(CASE WHEN l.DELINQUENTDATE >= DATE('now', '-60 days') AND l.DELINQUENTDATE < DATE('now', '-30 days') THEN l.DELINQUENTAMOUNT ELSE 0 END) AS days_30_59,
    SUM(CASE WHEN l.DELINQUENTDATE >= DATE('now', '-90 days') AND l.DELINQUENTDATE < DATE('now', '-60 days') THEN l.DELINQUENTAMOUNT ELSE 0 END) AS days_60_89,
    SUM(CASE WHEN l.DELINQUENTDATE >= DATE('now', '-180 days') AND l.DELINQUENTDATE < DATE('now', '-90 days') THEN l.DELINQUENTAMOUNT ELSE 0 END) AS days_90_179,
    SUM(CASE WHEN l.DELINQUENTDATE < DATE('now', '-180 days') THEN l.DELINQUENTAMOUNT ELSE 0 END) AS days_180_plus
FROM LOAN l
WHERE l.DELINQUENTAMOUNT > 0 AND l.CLOSEDATE IS NULL;
```

```sql
-- Question: Show total shares and loans by product type for the call report
-- SQL:
SELECT 'SHARES' AS category, s.SHARETYPE AS type_code, s.SHAREDESCRIPTION AS description,
       COUNT(*) AS account_count, SUM(s.BALANCE) AS total_balance
FROM SHARE s WHERE s.CLOSEDATE IS NULL
GROUP BY s.SHARETYPE, s.SHAREDESCRIPTION
UNION ALL
SELECT 'LOANS', l.LOANTYPE, l.LOANDESCRIPTION,
       COUNT(*), SUM(l.BALANCE)
FROM LOAN l WHERE l.CLOSEDATE IS NULL
GROUP BY l.LOANTYPE, l.LOANDESCRIPTION
ORDER BY category, type_code;
```

```sql
-- Question: What is the net worth ratio?
-- SQL:
SELECT
    (SELECT SUM(GLBALANCE) FROM GLACCOUNT WHERE GLTYPE = 3) AS total_equity,
    (SELECT SUM(GLBALANCE) FROM GLACCOUNT WHERE GLTYPE = 1) AS total_assets,
    ROUND(
        CAST((SELECT SUM(GLBALANCE) FROM GLACCOUNT WHERE GLTYPE = 3) AS REAL) /
        NULLIF((SELECT SUM(GLBALANCE) FROM GLACCOUNT WHERE GLTYPE = 1), 0) * 100,
    2) AS net_worth_ratio_pct;
```

```sql
-- Question: Show total charge-offs by loan type this year
-- SQL:
SELECT l.LOANTYPE, COUNT(*) AS chargeoff_count,
       SUM(l.CHARGEOFFAMOUNT) AS total_charged_off
FROM LOAN l
WHERE l.CHARGEOFFDATE >= DATE('now', 'start of year')
GROUP BY l.LOANTYPE
ORDER BY total_charged_off DESC;
```

```sql
-- Question: What is the loan-to-share ratio?
-- SQL:
SELECT
    (SELECT SUM(BALANCE) FROM LOAN WHERE CLOSEDATE IS NULL) AS total_loans,
    (SELECT SUM(BALANCE) FROM SHARE WHERE CLOSEDATE IS NULL) AS total_shares,
    ROUND(
        CAST((SELECT SUM(BALANCE) FROM LOAN WHERE CLOSEDATE IS NULL) AS REAL) /
        NULLIF((SELECT SUM(BALANCE) FROM SHARE WHERE CLOSEDATE IS NULL), 0) * 100,
    2) AS loan_to_share_ratio_pct;
```

```sql
-- Question: How many members joined and left this year?
-- SQL:
SELECT
    (SELECT COUNT(*) FROM ACCOUNT WHERE OPENDATE >= DATE('now', 'start of year') AND MBRSTATUSCODE = 0) AS new_members,
    (SELECT COUNT(*) FROM ACCOUNT WHERE CLOSEDATE >= DATE('now', 'start of year')) AS closed_members;
```

```sql
-- Question: What is total uninsured deposit exposure over $250,000?
-- SQL:
SELECT COUNT(*) AS accounts_over_limit,
       SUM(total_balance - 250000) AS uninsured_exposure
FROM (
    SELECT s.ACCOUNTNUMBER, SUM(s.BALANCE) AS total_balance
    FROM SHARE s
    WHERE s.CLOSEDATE IS NULL
    GROUP BY s.ACCOUNTNUMBER
    HAVING SUM(s.BALANCE) > 250000
);
```

---

## 8. Audit / File Maintenance (6 examples)

```sql
-- Question: Who changed member 12345's address?
-- SQL:
SELECT fm.FMHDATE, fm.FMHTIME, fm.FMHUSERID, fm.FMHFIELDNAME,
       fm.FMHOLDDATA, fm.FMHNEWDATA
FROM FMHISTORY fm
WHERE fm.ACCOUNTNUMBER = '0000012345' AND fm.FMHRECORDTYPE = 3
AND fm.FMHFIELDNAME LIKE '%STREET%' OR fm.FMHFIELDNAME LIKE '%CITY%'
    OR fm.FMHFIELDNAME LIKE '%STATE%' OR fm.FMHFIELDNAME LIKE '%ZIP%'
ORDER BY fm.FMHDATE DESC, fm.FMHTIME DESC;
```

```sql
-- Question: Show all interest rate changes on loans in the last 30 days
-- SQL:
SELECT fm.ACCOUNTNUMBER, fm.FMHSUBRECORDID AS loan_id,
       fm.FMHDATE, fm.FMHUSERID, fm.FMHOLDDATA AS old_rate, fm.FMHNEWDATA AS new_rate
FROM FMHISTORY fm
WHERE fm.FMHRECORDTYPE = 2 AND fm.FMHFIELDNAME LIKE '%INTERESTRATE%'
AND fm.FMHDATE >= DATE('now', '-30 days')
ORDER BY fm.FMHDATE DESC;
```

```sql
-- Question: Show all file maintenance by user 2050 today
-- SQL:
SELECT fm.ACCOUNTNUMBER, fm.FMHRECORDTYPE, fm.FMHFIELDNAME,
       fm.FMHOLDDATA, fm.FMHNEWDATA, fm.FMHTIME
FROM FMHISTORY fm
WHERE fm.FMHUSERID = 2050 AND fm.FMHDATE = DATE('now')
ORDER BY fm.FMHTIME;
```

```sql
-- Question: Show all changes to member status codes in the last 7 days
-- SQL:
SELECT fm.ACCOUNTNUMBER, a.SHORTNAME, fm.FMHDATE, fm.FMHUSERID,
       fm.FMHOLDDATA AS old_status, fm.FMHNEWDATA AS new_status
FROM FMHISTORY fm
JOIN ACCOUNT a ON fm.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE fm.FMHRECORDTYPE = 0 AND fm.FMHFIELDNAME LIKE '%MBRSTATUSCODE%'
AND fm.FMHDATE >= DATE('now', '-7 days')
ORDER BY fm.FMHDATE DESC;
```

```sql
-- Question: Which accounts had warning codes added recently?
-- SQL:
SELECT fm.ACCOUNTNUMBER, a.SHORTNAME, fm.FMHDATE, fm.FMHUSERID,
       fm.FMHFIELDNAME, fm.FMHOLDDATA, fm.FMHNEWDATA
FROM FMHISTORY fm
JOIN ACCOUNT a ON fm.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE fm.FMHRECORDTYPE = 0 AND fm.FMHFIELDNAME LIKE '%WARNING%'
AND fm.FMHNEWDATA != '0' AND fm.FMHDATE >= DATE('now', '-30 days')
ORDER BY fm.FMHDATE DESC;
```

```sql
-- Question: How many file maintenance records were created per day this week?
-- SQL:
SELECT fm.FMHDATE, COUNT(*) AS fm_count
FROM FMHISTORY fm
WHERE fm.FMHDATE >= DATE('now', '-7 days')
GROUP BY fm.FMHDATE
ORDER BY fm.FMHDATE;
```

---

## 9. Card / EFT (6 examples)

```sql
-- Question: Show all lost or stolen cards
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, c.CARDLOCATOR, c.CARDTYPE,
       c.CARDSTATUS, c.ISSUEDDATE
FROM CARD c
JOIN ACCOUNT a ON c.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE c.CARDSTATUS IN (2, 3)
ORDER BY c.ISSUEDDATE DESC;
```

```sql
-- Question: How many active debit cards do we have?
-- SQL:
SELECT COUNT(*) AS active_debit_cards
FROM CARD c
WHERE c.CARDTYPE = 1 AND c.CARDSTATUS = 0;
```

```sql
-- Question: Which cards are expiring in the next 60 days?
-- SQL:
SELECT a.ACCOUNTNUMBER, a.SHORTNAME, c.CARDLOCATOR, c.EMBOSSEDNAME,
       c.EXPIRATIONDATE
FROM CARD c
JOIN ACCOUNT a ON c.ACCOUNTNUMBER = a.ACCOUNTNUMBER
WHERE c.CARDSTATUS = 0
AND c.EXPIRATIONDATE BETWEEN DATE('now') AND DATE('now', '+60 days')
ORDER BY c.EXPIRATIONDATE;
```

```sql
-- Question: Show member 12345's EFT records
-- SQL:
SELECT e.EFTLOCATOR, e.EFTTYPE, e.EFTSTATUS, e.EFTISSUEDDATE, e.EFTEXPIRATIONDATE
FROM EFT e
WHERE e.ACCOUNTNUMBER = '0000012345'
ORDER BY e.EFTLOCATOR;
```

```sql
-- Question: How many cards were reported stolen this year?
-- SQL:
SELECT COUNT(*) AS stolen_cards
FROM CARD c
WHERE c.CARDSTATUS = 3 AND c.ISSUEDDATE >= DATE('now', 'start of year');
```

```sql
-- Question: Show POS transaction volume by day for the past week
-- SQL:
SELECT st.POSTDATE, COUNT(*) AS pos_count, SUM(ABS(st.AMOUNT)) AS total_pos_amount
FROM SHARE_TRANSACTION st
WHERE st.TRANSCODE = 18 AND st.POSTDATE >= DATE('now', '-7 days')
GROUP BY st.POSTDATE
ORDER BY st.POSTDATE;
```

---

## 10. General Ledger (6 examples)

```sql
-- Question: Show the current balance sheet summary
-- SQL:
SELECT
    CASE GLTYPE
        WHEN 1 THEN 'Assets'
        WHEN 2 THEN 'Liabilities'
        WHEN 3 THEN 'Equity'
        WHEN 4 THEN 'Income'
        WHEN 5 THEN 'Expense'
    END AS gl_category,
    COUNT(*) AS account_count,
    SUM(GLBALANCE) AS total_balance
FROM GLACCOUNT
WHERE GLSTATUS = 0
GROUP BY GLTYPE
ORDER BY GLTYPE;
```

```sql
-- Question: Show GL accounts that are over budget
-- SQL:
SELECT GLACCOUNTNUMBER, GLDESCRIPTION, GLBALANCE, GLBUDGETAMOUNT,
       (GLBALANCE - GLBUDGETAMOUNT) AS over_budget_amount
FROM GLACCOUNT
WHERE GLTYPE = 5 AND GLBALANCE > GLBUDGETAMOUNT AND GLBUDGETAMOUNT > 0
ORDER BY over_budget_amount DESC;
```

```sql
-- Question: Show all GL transactions for account 110100 this month
-- SQL:
SELECT glh.GLHPOSTDATE, glh.GLHAMOUNT, glh.GLHDESCRIPTION, glh.GLHBATCHID
FROM GLHISTORY glh
WHERE glh.GLACCOUNTNUMBER = '110100'
AND glh.GLHPOSTDATE >= DATE('now', 'start of month')
ORDER BY glh.GLHPOSTDATE, glh.GLHSEQUENCE;
```

```sql
-- Question: What is total income versus total expenses year to date?
-- SQL:
SELECT
    SUM(CASE WHEN GLTYPE = 4 THEN GLYTDACTIVITY ELSE 0 END) AS total_income_ytd,
    SUM(CASE WHEN GLTYPE = 5 THEN GLYTDACTIVITY ELSE 0 END) AS total_expense_ytd,
    SUM(CASE WHEN GLTYPE = 4 THEN GLYTDACTIVITY ELSE 0 END) -
    SUM(CASE WHEN GLTYPE = 5 THEN GLYTDACTIVITY ELSE 0 END) AS net_income_ytd
FROM GLACCOUNT
WHERE GLSTATUS = 0;
```

```sql
-- Question: Show GL activity by branch this month
-- SQL:
SELECT g.GLBRANCHID, SUM(glh.GLHAMOUNT) AS net_activity,
       COUNT(*) AS transaction_count
FROM GLHISTORY glh
JOIN GLACCOUNT g ON glh.GLACCOUNTNUMBER = g.GLACCOUNTNUMBER
WHERE glh.GLHPOSTDATE >= DATE('now', 'start of month')
GROUP BY g.GLBRANCHID
ORDER BY g.GLBRANCHID;
```

```sql
-- Question: Which expense accounts had the largest increase this year?
-- SQL:
SELECT GLACCOUNTNUMBER, GLDESCRIPTION, GLYTDACTIVITY,
       GLBUDGETAMOUNT,
       ROUND(CAST(GLYTDACTIVITY AS REAL) / NULLIF(GLBUDGETAMOUNT, 0) * 100, 1) AS pct_of_budget
FROM GLACCOUNT
WHERE GLTYPE = 5 AND GLSTATUS = 0 AND GLYTDACTIVITY > 0
ORDER BY GLYTDACTIVITY DESC
LIMIT 10;
```
