# Synthetic Episys Schema for VaultQL Development

> **PRD Sections Amended**: 3.1 (Core Processing), 4.2 (Schema Adapter), 5.1 (Data Model)
>
> **Purpose**: Realistic synthetic schema modeling Symitar Episys record families for development, testing, and few-shot prompt engineering. Based on publicly documented SymXchange WSDL record families, PowerOn record types, and NCUA 5300 Call Report data elements.

---

## Design Principles

1. **Naming mimics real Episys conventions**: Abbreviated, uppercase, prefixed by record family (e.g., `SH` for Share, `LN` for Loan, `FM` for File Maintenance)
2. **Denormalized structure**: Episys is not a normalized RDBMS -- records nest under ACCOUNT with repeating groups
3. **Institution-specific fields**: `USERCHAR01`-`USERCHAR04` and `USERNUMBER01`-`USERNUMBER04` simulate custom fields per CU
4. **Data types match PowerOn conventions**: `CHARACTER`, `NUMBER`, `MONEY`, `DATE`, `CODE` (enum-like integers)

---

## Table Definitions (SQLite DDL)

### 1. ACCOUNT (Member master record)

```sql
CREATE TABLE ACCOUNT (
    ACCOUNTNUMBER       CHARACTER(10) PRIMARY KEY,  -- Member/account number
    ACCTTYPE            INTEGER NOT NULL,            -- 0=Individual, 1=Joint, 2=Organization
    SHORTNAME           CHARACTER(20),               -- Abbreviated member name
    SSNTINOVERRIDE      CHARACTER(9),                -- SSN/TIN (de-identified in prod)
    BIRTHDATE           DATE,
    OPENDATE            DATE NOT NULL,
    CLOSEDATE           DATE,
    BRANCHID            INTEGER DEFAULT 0,           -- Branch number
    MBRSTATUSCODE       INTEGER DEFAULT 0,           -- 0=Active, 1=Restricted, 2=Closed, 3=Deceased
    WARNINGCODE01       INTEGER DEFAULT 0,           -- CU-defined warning codes
    WARNINGCODE02       INTEGER DEFAULT 0,
    EMAILADDR           CHARACTER(64),
    HOUSEHOLDID         INTEGER,                     -- Household grouping
    CREATEDBY           INTEGER,                     -- Teller/user ID
    LASTTRANDATE        DATE,                        -- Last financial transaction
    USERCHAR01          CHARACTER(40),               -- CU-custom field 1
    USERCHAR02          CHARACTER(40),               -- CU-custom field 2
    USERCHAR03          CHARACTER(40),               -- CU-custom field 3
    USERCHAR04          CHARACTER(40),               -- CU-custom field 4
    USERNUMBER01        MONEY DEFAULT 0,             -- CU-custom numeric 1
    USERNUMBER02        MONEY DEFAULT 0,             -- CU-custom numeric 2
    RECORDCHANGEDATE    DATE
);
```

### 2. NAME (Name/address records, multiple per account)

```sql
CREATE TABLE NAME (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    NAMELOCATOR         INTEGER NOT NULL,            -- Unique locator within account
    NAMETYPE            INTEGER NOT NULL,             -- 0=Primary, 1=Joint, 2=Beneficiary, 3=POA, 4=Trustee
    FIRST               CHARACTER(20),
    MIDDLE              CHARACTER(20),
    LAST                CHARACTER(40),
    SUFFIX              CHARACTER(4),
    SSN                 CHARACTER(9),
    BIRTHDATE           DATE,
    STREET              CHARACTER(40),
    EXTADDRESS          CHARACTER(40),               -- Address line 2
    CITY                CHARACTER(20),
    STATE               CHARACTER(2),
    ZIPCODE             CHARACTER(10),
    HOMEPHONE           CHARACTER(10),
    WORKPHONE           CHARACTER(10),
    MOBILEPHONE         CHARACTER(10),
    EMAILADDRESS        CHARACTER(64),
    EXPDATE             DATE,                        -- Expiration (for POA/Trustee)
    IDTYPE              INTEGER,                     -- Government ID type code
    IDNUMBER            CHARACTER(20),
    IDEXPDATE           DATE,
    PRIMARY KEY (ACCOUNTNUMBER, NAMELOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 3. SHARE (Deposit accounts -- savings, checking, CDs, IRAs)

```sql
CREATE TABLE SHARE (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    SHAREID             CHARACTER(4) NOT NULL,       -- ID within account (0000=primary savings)
    SHARETYPE           INTEGER NOT NULL,             -- 0=Savings, 1=Draft/Checking, 2=CD, 3=IRA, 4=MMA, 5=Club
    SHAREDESCRIPTION    CHARACTER(26),               -- CU-defined description
    SHARECODE           INTEGER DEFAULT 0,
    OPENDATE            DATE NOT NULL,
    CLOSEDATE           DATE,
    BALANCE             MONEY DEFAULT 0,             -- Current balance
    AVAILABLEBALANCE    MONEY DEFAULT 0,             -- Available (after holds)
    ORIGINALBALANCE     MONEY DEFAULT 0,             -- Opening deposit
    DIVRATE             REAL DEFAULT 0,              -- Dividend/interest rate
    DIVTYPE             INTEGER DEFAULT 0,           -- Dividend type code
    DIVYTD              MONEY DEFAULT 0,             -- Year-to-date dividends
    MATURITYDATE        DATE,                        -- CD/IRA maturity
    TERMFREQUENCY       INTEGER,                     -- CD term in months
    MINAMOUNT           MONEY DEFAULT 0,             -- Minimum balance required
    PENALTYAMOUNT       MONEY DEFAULT 0,
    OVERDRAFTPRIORITY   INTEGER DEFAULT 0,
    OVERDRAFTACCOUNT    CHARACTER(10),
    OVERDRAFTSHAREID    CHARACTER(4),
    STATEMENTFREQUENCY  INTEGER DEFAULT 1,           -- Statement cycle code
    LASTDIVDATE         DATE,
    REGULATIONDCOUNT    INTEGER DEFAULT 0,           -- Reg D withdrawal count
    REGULATIONDLIMIT    INTEGER DEFAULT 6,
    IRSCODE             INTEGER DEFAULT 0,           -- IRS plan code
    IRSDISTRIBCODE      INTEGER DEFAULT 0,
    USERCHAR01          CHARACTER(40),
    USERNUMBER01        MONEY DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, SHAREID),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 4. LOAN (Loan accounts -- auto, mortgage, credit card, LOC, student)

```sql
CREATE TABLE LOAN (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    LOANID              CHARACTER(4) NOT NULL,       -- Loan ID within account
    LOANTYPE            INTEGER NOT NULL,             -- 0=Closed-end, 1=Open-end, 2=LOC, 3=CreditCard, 4=Mortgage, 5=Student
    LOANDESCRIPTION     CHARACTER(26),
    LOANCODE            INTEGER DEFAULT 0,           -- CU-defined loan category
    OPENDATE            DATE NOT NULL,
    CLOSEDATE           DATE,
    BALANCE             MONEY DEFAULT 0,             -- Current principal balance
    ORIGINALBALANCE     MONEY DEFAULT 0,             -- Original loan amount
    INTERESTRATE        REAL NOT NULL,
    RATETYPE            INTEGER DEFAULT 0,           -- 0=Fixed, 1=Variable
    PAYMENTAMOUNT       MONEY DEFAULT 0,             -- Regular payment amount
    PAYMENTFREQUENCY    INTEGER DEFAULT 4,           -- 1=Annual, 2=SemiAnnual, 4=Monthly, 8=BiWeekly
    DUEDATE             DATE,                        -- Next payment due
    MATURITYDATE        DATE,
    INTERESTUNPAID      MONEY DEFAULT 0,             -- Accrued unpaid interest
    INTERESTYTD         MONEY DEFAULT 0,             -- YTD interest charged
    LATEFEEYTD          MONEY DEFAULT 0,
    PAYMENTDUE          MONEY DEFAULT 0,             -- Amount currently due
    PASTDUEAMOUNT       MONEY DEFAULT 0,
    DELINQUENTAMOUNT    MONEY DEFAULT 0,
    DELINQUENTDATE      DATE,
    CHARGEOFFAMOUNT     MONEY DEFAULT 0,
    CHARGEOFFDATE       DATE,
    CHARGEOFFTYPE       INTEGER DEFAULT 0,
    COLLATERALCODE      INTEGER DEFAULT 0,           -- Collateral type
    COLLATERALDESC      CHARACTER(40),
    CREDITLIMIT         MONEY DEFAULT 0,             -- For LOC/CC
    CASHADVANCELIMIT    MONEY DEFAULT 0,
    PAYMENTHISTORY      CHARACTER(24),               -- 24-month payment performance string
    LATETRANSCOUNT      INTEGER DEFAULT 0,
    LASTPAYMENTDATE     DATE,
    LASTPAYMENTAMOUNT   MONEY DEFAULT 0,
    LOANOFFICER         INTEGER DEFAULT 0,           -- Employee/officer code
    PARTICIPATIONPCT    REAL DEFAULT 100,            -- Participation percentage
    USERCHAR01          CHARACTER(40),
    USERNUMBER01        MONEY DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, LOANID),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 5. LNSEGMENT (Loan sub-segments for split-rate loans)

```sql
CREATE TABLE LNSEGMENT (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    LOANID              CHARACTER(4) NOT NULL,
    SEGMENTID           INTEGER NOT NULL,
    SEGMENTBALANCE      MONEY DEFAULT 0,
    SEGMENTRATE         REAL DEFAULT 0,
    SEGMENTRATETYPE     INTEGER DEFAULT 0,
    SEGMENTPAYMENT      MONEY DEFAULT 0,
    SEGMENTMATURITY     DATE,
    PRIMARY KEY (ACCOUNTNUMBER, LOANID, SEGMENTID),
    FOREIGN KEY (ACCOUNTNUMBER, LOANID) REFERENCES LOAN(ACCOUNTNUMBER, LOANID)
);
```

### 6. SHARE_TRANSACTION (Share/deposit transaction history)

```sql
CREATE TABLE SHARE_TRANSACTION (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    SHAREID             CHARACTER(4) NOT NULL,
    SEQUENCENUMBER      INTEGER NOT NULL,            -- Transaction sequence
    POSTDATE            DATE NOT NULL,
    EFFECTIVEDATE       DATE,
    TRANSCODE           INTEGER NOT NULL,            -- Transaction type code
    TRANSDESCRIPTION    CHARACTER(40),
    AMOUNT              MONEY NOT NULL,
    NEWBALANCE          MONEY,
    SOURCECODE          INTEGER DEFAULT 0,           -- 0=Teller, 1=ATM, 2=ACH, 3=Wire, 4=Online, 5=Mobile
    CONFIRMATIONNUMBER  CHARACTER(20),
    TRACERNUMBER        CHARACTER(20),
    BRANCH              INTEGER DEFAULT 0,
    USERID              INTEGER DEFAULT 0,           -- Teller/processor ID
    VOIDFLAG            INTEGER DEFAULT 0,           -- 0=Normal, 1=Voided
    CHECKNUM            CHARACTER(10),               -- Check number if applicable
    BATCHSEQUENCE       INTEGER DEFAULT 0,
    COMMENTCODE         INTEGER DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, SHAREID, SEQUENCENUMBER),
    FOREIGN KEY (ACCOUNTNUMBER, SHAREID) REFERENCES SHARE(ACCOUNTNUMBER, SHAREID)
);
```

### 7. LOAN_TRANSACTION (Loan transaction history)

```sql
CREATE TABLE LOAN_TRANSACTION (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    LOANID              CHARACTER(4) NOT NULL,
    SEQUENCENUMBER      INTEGER NOT NULL,
    POSTDATE            DATE NOT NULL,
    EFFECTIVEDATE       DATE,
    TRANSCODE           INTEGER NOT NULL,
    TRANSDESCRIPTION    CHARACTER(40),
    AMOUNT              MONEY NOT NULL,
    PRINCIPALAMOUNT     MONEY DEFAULT 0,
    INTERESTAMOUNT      MONEY DEFAULT 0,
    ESCROWAMOUNT        MONEY DEFAULT 0,
    LATEFEEAMOUNT       MONEY DEFAULT 0,
    NEWBALANCE          MONEY,
    SOURCECODE          INTEGER DEFAULT 0,
    CONFIRMATIONNUMBER  CHARACTER(20),
    BRANCH              INTEGER DEFAULT 0,
    USERID              INTEGER DEFAULT 0,
    VOIDFLAG            INTEGER DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, LOANID, SEQUENCENUMBER),
    FOREIGN KEY (ACCOUNTNUMBER, LOANID) REFERENCES LOAN(ACCOUNTNUMBER, LOANID)
);
```

### 8. FMHISTORY (File Maintenance / Audit Trail)

```sql
CREATE TABLE FMHISTORY (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    FMHLOCATOR          INTEGER NOT NULL,            -- Unique FM record locator
    FMHRECORDTYPE       INTEGER NOT NULL,            -- Record family modified (0=Account, 1=Share, 2=Loan, 3=Name, etc.)
    FMHFIELDNUMBER      INTEGER NOT NULL,            -- Field number within record type
    FMHFIELDNAME        CHARACTER(30),               -- Field name (abbreviated)
    FMHDATE             DATE NOT NULL,
    FMHTIME             INTEGER,                     -- HHMM format
    FMHUSERID           INTEGER NOT NULL,            -- User who made change
    FMHOLDDATA          CHARACTER(40),               -- Previous value
    FMHNEWDATA          CHARACTER(40),               -- New value
    FMHSUBRECORDID      CHARACTER(4),                -- Share/Loan ID if applicable
    FMHBRANCH           INTEGER DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, FMHLOCATOR)
);
```

### 9. TRACKING (CU-defined tracking records, multi-purpose)

```sql
CREATE TABLE TRACKING (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    TRACKINGTYPE        INTEGER NOT NULL,            -- CU-defined type (e.g., 10=BSA, 20=Collections, 30=Marketing)
    TRACKINGLOCATOR     INTEGER NOT NULL,
    TRACKINGDATE        DATE,
    TRACKINGEXPIRATIONDATE DATE,
    TRACKINGCREATEDBY   INTEGER,
    TRACKINGUSERNUMBER01 MONEY DEFAULT 0,
    TRACKINGUSERNUMBER02 MONEY DEFAULT 0,
    TRACKINGUSERCHAR01  CHARACTER(40),
    TRACKINGUSERCHAR02  CHARACTER(40),
    TRACKINGUSERCHAR03  CHARACTER(40),
    TRACKINGUSERCHAR04  CHARACTER(40),
    TRACKINGUSERCODE01  INTEGER DEFAULT 0,
    TRACKINGUSERCODE02  INTEGER DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, TRACKINGTYPE, TRACKINGLOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 10. PREFERENCE (Account service preferences)

```sql
CREATE TABLE PREFERENCE (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    PREFERENCETYPE      INTEGER NOT NULL,            -- Service type (e.g., 1=ATM, 2=Debit, 3=Online, 4=Bill Pay, 5=Wire)
    PREFERENCELOCATOR   INTEGER NOT NULL,
    PREFERENCESTATUS    INTEGER DEFAULT 0,           -- 0=Active, 1=Suspended, 2=Closed
    ENROLLDATE          DATE,
    EXPIRATIONDATE      DATE,
    LASTACTIVITYDATE    DATE,
    PREFERENCEDATA01    CHARACTER(40),               -- Service-specific data
    PREFERENCEDATA02    CHARACTER(40),
    PRIMARY KEY (ACCOUNTNUMBER, PREFERENCETYPE, PREFERENCELOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 11. EFT (Electronic Funds Transfer records)

```sql
CREATE TABLE EFT (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    EFTLOCATOR          INTEGER NOT NULL,
    EFTTYPE             INTEGER NOT NULL,            -- 0=ATM, 1=Debit, 2=ACH
    EFTGROUPNUMBER      INTEGER DEFAULT 0,
    EFTISSUEDDATE       DATE,
    EFTEXPIRATIONDATE   DATE,
    EFTSTATUS           INTEGER DEFAULT 0,           -- 0=Active, 1=Lost, 2=Stolen, 3=Expired
    EFTCARDNUMBER       CHARACTER(19),               -- Tokenized/masked in prod
    PRIMARY KEY (ACCOUNTNUMBER, EFTLOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 12. CARD (Debit/ATM card records)

```sql
CREATE TABLE CARD (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    CARDLOCATOR         INTEGER NOT NULL,
    CARDNUMBER          CHARACTER(19),               -- Tokenized/masked
    CARDTYPE            INTEGER DEFAULT 0,           -- 0=ATM, 1=Debit, 2=CreditCard
    CARDSTATUS          INTEGER DEFAULT 0,           -- 0=Active, 1=Inactive, 2=Lost, 3=Stolen
    ISSUEDDATE          DATE,
    EXPIRATIONDATE      DATE,
    EMBOSSEDNAME        CHARACTER(26),
    DAILYLIMIT          MONEY DEFAULT 0,
    POINTOFSALELIMIT    MONEY DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, CARDLOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 13. HOUSEHOLD (Household/relationship grouping)

```sql
CREATE TABLE HOUSEHOLD (
    HOUSEHOLDID         INTEGER PRIMARY KEY,
    HOUSEHOLDNAME       CHARACTER(40),
    PRIMARYACCOUNTNUMBER CHARACTER(10),
    CREATEDATE          DATE,
    MEMBERCOUNT         INTEGER DEFAULT 0
);
```

### 14. COMMENT (Account notes/comments)

```sql
CREATE TABLE COMMENT (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    COMMENTLOCATOR      INTEGER NOT NULL,
    COMMENTDATE         DATE NOT NULL,
    COMMENTTIME         INTEGER,                     -- HHMM
    COMMENTUSERID       INTEGER,
    COMMENTEXPIRATIONDATE DATE,
    COMMENTTEXT         CHARACTER(256),
    COMMENTCODE         INTEGER DEFAULT 0,           -- CU-defined category
    PRIMARY KEY (ACCOUNTNUMBER, COMMENTLOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 15. LOAN_HOLD (Pending/scheduled loan disbursement holds)

```sql
CREATE TABLE LOAN_HOLD (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    LOANID              CHARACTER(4) NOT NULL,
    HOLDLOCATOR         INTEGER NOT NULL,
    HOLDAMOUNT          MONEY NOT NULL,
    HOLDDATE            DATE NOT NULL,
    HOLDEXPIRATIONDATE  DATE,
    HOLDREASON          INTEGER DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, LOANID, HOLDLOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER, LOANID) REFERENCES LOAN(ACCOUNTNUMBER, LOANID)
);
```

### 16. SHARE_HOLD (Deposit account holds)

```sql
CREATE TABLE SHARE_HOLD (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    SHAREID             CHARACTER(4) NOT NULL,
    HOLDLOCATOR         INTEGER NOT NULL,
    HOLDAMOUNT          MONEY NOT NULL,
    HOLDDATE            DATE NOT NULL,
    HOLDEXPIRATIONDATE  DATE,
    HOLDREASON          INTEGER DEFAULT 0,           -- 0=Regulatory, 1=Admin, 2=Legal
    HOLDTYPE            INTEGER DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, SHAREID, HOLDLOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER, SHAREID) REFERENCES SHARE(ACCOUNTNUMBER, SHAREID)
);
```

### 17. LOAN_ESCROW (Mortgage escrow sub-records)

```sql
CREATE TABLE LOAN_ESCROW (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    LOANID              CHARACTER(4) NOT NULL,
    ESCROWTYPE          INTEGER NOT NULL,            -- 0=Taxes, 1=Insurance, 2=PMI, 3=Other
    ESCROWBALANCE       MONEY DEFAULT 0,
    ESCROWPAYMENT       MONEY DEFAULT 0,             -- Monthly escrow portion
    ESCROWNEXTDUEDATE   DATE,
    ESCROWANNUALAMOUNT  MONEY DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, LOANID, ESCROWTYPE),
    FOREIGN KEY (ACCOUNTNUMBER, LOANID) REFERENCES LOAN(ACCOUNTNUMBER, LOANID)
);
```

### 18. GLACCOUNT (General Ledger)

```sql
CREATE TABLE GLACCOUNT (
    GLACCOUNTNUMBER     CHARACTER(12) PRIMARY KEY,
    GLDESCRIPTION       CHARACTER(40),
    GLTYPE              INTEGER NOT NULL,            -- 1=Asset, 2=Liability, 3=Equity, 4=Income, 5=Expense
    GLBALANCE           MONEY DEFAULT 0,
    GLBUDGETAMOUNT      MONEY DEFAULT 0,
    GLYTDACTIVITY       MONEY DEFAULT 0,
    GLBRANCHID          INTEGER DEFAULT 0,
    GLSTATUS            INTEGER DEFAULT 0            -- 0=Active, 1=Inactive
);
```

### 19. GLHISTORY (GL transaction history)

```sql
CREATE TABLE GLHISTORY (
    GLACCOUNTNUMBER     CHARACTER(12) NOT NULL,
    GLHSEQUENCE         INTEGER NOT NULL,
    GLHPOSTDATE         DATE NOT NULL,
    GLHAMOUNT           MONEY NOT NULL,
    GLHDESCRIPTION      CHARACTER(40),
    GLHSOURCECODE       INTEGER DEFAULT 0,           -- Source system code
    GLHBATCHID          CHARACTER(10),
    PRIMARY KEY (GLACCOUNTNUMBER, GLHSEQUENCE),
    FOREIGN KEY (GLACCOUNTNUMBER) REFERENCES GLACCOUNT(GLACCOUNTNUMBER)
);
```

### 20. TRANSFER (Scheduled/recurring transfers)

```sql
CREATE TABLE TRANSFER (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    TRANSFERLOCATOR     INTEGER NOT NULL,
    TRANSFERTYPE        INTEGER NOT NULL,            -- 0=Internal, 1=ACH, 2=Wire
    SOURCESUBRECORDTYPE INTEGER DEFAULT 0,           -- 0=Share, 1=Loan
    SOURCESUBRECORDID   CHARACTER(4),
    DESTACCOUNTNUMBER   CHARACTER(10),
    DESTSUBRECORDTYPE   INTEGER DEFAULT 0,
    DESTSUBRECORDID     CHARACTER(4),
    TRANSFERAMOUNT      MONEY NOT NULL,
    FREQUENCY           INTEGER DEFAULT 0,           -- 0=OneTime, 1=Weekly, 2=BiWeekly, 4=Monthly, 12=Annual
    NEXTDATE            DATE,
    EXPIRATIONDATE      DATE,
    TRANSFERSTATUS      INTEGER DEFAULT 0,           -- 0=Active, 1=Suspended, 2=Expired
    LASTDATE            DATE,
    PRIMARY KEY (ACCOUNTNUMBER, TRANSFERLOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 21. IRS (IRS reporting sub-records)

```sql
CREATE TABLE IRS (
    ACCOUNTNUMBER       CHARACTER(10) NOT NULL,
    IRSLOCATOR          INTEGER NOT NULL,
    IRSPLANCODE         INTEGER NOT NULL,            -- IRS plan type
    IRSCONTRIBUTIONYTD  MONEY DEFAULT 0,
    IRSDISTRIBUTIONYTD  MONEY DEFAULT 0,
    IRSFAIRMARKETVALUE  MONEY DEFAULT 0,
    PRIMARY KEY (ACCOUNTNUMBER, IRSLOCATOR),
    FOREIGN KEY (ACCOUNTNUMBER) REFERENCES ACCOUNT(ACCOUNTNUMBER)
);
```

### 22. SITE (Branch/location records)

```sql
CREATE TABLE SITE (
    SITEID              INTEGER PRIMARY KEY,
    SITENAME            CHARACTER(40),
    SITEADDRESS         CHARACTER(40),
    SITECITY            CHARACTER(20),
    SITESTATE           CHARACTER(2),
    SITEZIPCODE         CHARACTER(10),
    SITEPHONE           CHARACTER(10),
    SITESTATUS          INTEGER DEFAULT 0            -- 0=Active, 1=Closed
);
```

---

## Relationship Map

```
ACCOUNT (1) ---< (N) NAME
ACCOUNT (1) ---< (N) SHARE ---< (N) SHARE_TRANSACTION
                                ---< (N) SHARE_HOLD
ACCOUNT (1) ---< (N) LOAN  ---< (N) LOAN_TRANSACTION
                             ---< (N) LNSEGMENT
                             ---< (N) LOAN_HOLD
                             ---< (N) LOAN_ESCROW
ACCOUNT (1) ---< (N) FMHISTORY
ACCOUNT (1) ---< (N) TRACKING
ACCOUNT (1) ---< (N) PREFERENCE
ACCOUNT (1) ---< (N) EFT
ACCOUNT (1) ---< (N) CARD
ACCOUNT (1) ---< (N) COMMENT
ACCOUNT (1) ---< (N) TRANSFER
ACCOUNT (1) ---< (N) IRS
ACCOUNT (N) ---  (1) HOUSEHOLD
ACCOUNT (N) ---  (1) SITE (via BRANCHID)
GLACCOUNT (1) ---< (N) GLHISTORY
```

---

## Transaction Code Reference

| Code | Category | Description |
|------|----------|-------------|
| 10   | Share    | Deposit (cash/check) |
| 11   | Share    | Withdrawal (cash) |
| 12   | Share    | Transfer in |
| 13   | Share    | Transfer out |
| 14   | Share    | ACH credit |
| 15   | Share    | ACH debit |
| 16   | Share    | ATM deposit |
| 17   | Share    | ATM withdrawal |
| 18   | Share    | POS/debit purchase |
| 19   | Share    | Wire credit |
| 20   | Share    | Wire debit |
| 21   | Share    | Dividend credit |
| 22   | Share    | Fee debit |
| 25   | Share    | Check paid |
| 30   | Loan     | Payment |
| 31   | Loan     | Advance/disbursement |
| 32   | Loan     | Late fee |
| 33   | Loan     | Interest charge |
| 34   | Loan     | Payoff |
| 35   | Loan     | Charge-off |
| 40   | Misc     | NSF fee |
| 41   | Misc     | Service charge |
| 42   | Misc     | Courtesy pay fee |

---
