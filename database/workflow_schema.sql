/*
==============================================================================
  E-Office Enterprise — Workflow Engine Database Schema (SQL Server 2019/2022)
  Schema: Workflow (14 core tables: 7 Definition + 7 Runtime)
  Design goals:
    1. Immutable Published/Archived versions enforced by DB triggers
    2. Strict VersionId locking per Instance via composite foreign keys
    3. Cross-version edge prevention via composite (NodeId, VersionId) FKs
    4. At most ONE Published version per Definition (filtered unique index)
    5. Safe JSON validation (ISJSON checks) — no dynamic SQL/JS execution
    6. Optimistic concurrency (ROWVERSION) + transactional Outbox with retry
    7. No multiple cascade paths (all FKs use default NO ACTION)
==============================================================================
*/

SET NOCOUNT ON;
GO

IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'Workflow')
BEGIN
    EXEC(N'CREATE SCHEMA Workflow');
END;
GO

/* ============================================================================
   1. DEFINITION GROUP (7 tables)
   ============================================================================ */

-- 1.1 Workflow.Definitions — Master definition metadata per business process
CREATE TABLE Workflow.Definitions (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Definitions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Code            NVARCHAR(64)     NOT NULL CONSTRAINT UQ_Workflow_Definitions_Code UNIQUE,
    Name            NVARCHAR(200)    NOT NULL,
    Description     NVARCHAR(1000)   NULL,
    Module          NVARCHAR(40)     NOT NULL,
    OwnerId         NVARCHAR(64)     NULL,
    IsActive        BIT              NOT NULL CONSTRAINT DF_Workflow_Definitions_IsActive DEFAULT (1),
    CreatedBy       NVARCHAR(100)    NOT NULL,
    CreatedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Definitions_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Definitions_UpdatedAt DEFAULT SYSUTCDATETIME(),
    RowVersion      ROWVERSION       NOT NULL,

    CONSTRAINT CK_Workflow_Definitions_Module
        CHECK (Module IN (N'Inventory', N'Document', N'Project', N'Finance', N'HR', N'Work')),
    CONSTRAINT CK_Workflow_Definitions_Code_NotEmpty
        CHECK (LEN(LTRIM(RTRIM(Code))) > 0)
);
GO

-- 1.2 Workflow.Versions — Versioned lifecycle (Draft -> Validating -> Published -> Archived)
CREATE TABLE Workflow.Versions (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Versions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    DefinitionId    UNIQUEIDENTIFIER NOT NULL,
    VersionNumber   INT              NOT NULL,
    Status          NVARCHAR(20)     NOT NULL CONSTRAINT DF_Workflow_Versions_Status DEFAULT (N'Draft'),
    ChangeNote      NVARCHAR(500)    NULL,
    CreatedBy       NVARCHAR(100)    NOT NULL,
    CreatedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Versions_CreatedAt DEFAULT SYSUTCDATETIME(),
    ValidatedAt     DATETIME2(3)     NULL,
    PublishedAt     DATETIME2(3)     NULL,
    PublishedBy     NVARCHAR(100)    NULL,
    ArchivedAt      DATETIME2(3)     NULL,
    RowVersion      ROWVERSION       NOT NULL,

    CONSTRAINT FK_Workflow_Versions_Definition
        FOREIGN KEY (DefinitionId) REFERENCES Workflow.Definitions (Id),
    CONSTRAINT UQ_Workflow_Versions_DefNum
        UNIQUE (DefinitionId, VersionNumber),
    CONSTRAINT UQ_Workflow_Versions_IdDef
        UNIQUE (Id, DefinitionId),
    CONSTRAINT CK_Workflow_Versions_Number
        CHECK (VersionNumber >= 1),
    CONSTRAINT CK_Workflow_Versions_Status
        CHECK (Status IN (N'Draft', N'Validating', N'Published', N'Archived')),
    CONSTRAINT CK_Workflow_Versions_PublishedMeta
        CHECK (Status <> N'Published' OR (PublishedAt IS NOT NULL AND PublishedBy IS NOT NULL))
);
GO

-- Guarantee at most ONE Published version per Definition
CREATE UNIQUE INDEX UX_Workflow_Versions_OnePublished
    ON Workflow.Versions (DefinitionId)
    WHERE Status = N'Published';
GO

-- 1.3 Workflow.Nodes — Designer steps within a specific Version
CREATE TABLE Workflow.Nodes (
    Id               UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Nodes PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    VersionId        UNIQUEIDENTIFIER NOT NULL,
    Code             NVARCHAR(64)     NOT NULL,
    NodeType         NVARCHAR(30)     NOT NULL,
    Title            NVARCHAR(200)    NOT NULL,
    Description      NVARCHAR(500)    NULL,
    PosX             INT              NOT NULL CONSTRAINT DF_Workflow_Nodes_PosX DEFAULT (0),
    PosY             INT              NOT NULL CONSTRAINT DF_Workflow_Nodes_PosY DEFAULT (0),
    SlaHours         INT              NULL,
    OverdueAction    NVARCHAR(30)     NULL,
    CompletionAction NVARCHAR(40)     NULL,
    EndOutcome       NVARCHAR(20)     NULL,
    ConfigJson       NVARCHAR(MAX)    NULL,

    CONSTRAINT FK_Workflow_Nodes_Version
        FOREIGN KEY (VersionId) REFERENCES Workflow.Versions (Id),
    CONSTRAINT UQ_Workflow_Nodes_VersionCode
        UNIQUE (VersionId, Code),
    CONSTRAINT UQ_Workflow_Nodes_IdVersion
        UNIQUE (Id, VersionId),
    CONSTRAINT CK_Workflow_Nodes_Type
        CHECK (NodeType IN (
            N'Start', N'Approval', N'Condition', N'Notification',
            N'End', N'Parallel', N'Delay', N'SubWorkflow'
        )),
    CONSTRAINT CK_Workflow_Nodes_SlaHours
        CHECK (SlaHours IS NULL OR SlaHours >= 1),
    CONSTRAINT CK_Workflow_Nodes_OverdueAction
        CHECK (OverdueAction IS NULL OR OverdueAction IN (N'Remind', N'Escalate', N'FlagOverdue')),
    CONSTRAINT CK_Workflow_Nodes_CompletionAction
        CHECK (CompletionAction IS NULL OR CompletionAction IN (N'Advance', N'Complete', N'Reject', N'ReturnToRequester')),
    CONSTRAINT CK_Workflow_Nodes_EndOutcome
        CHECK (EndOutcome IS NULL OR EndOutcome IN (N'Approved', N'Rejected', N'Returned')),
    CONSTRAINT CK_Workflow_Nodes_ConfigJson
        CHECK (ConfigJson IS NULL OR ISJSON(ConfigJson) = 1)
);
GO

-- 1.4 Workflow.Transitions — Directed edges between nodes in the SAME Version
CREATE TABLE Workflow.Transitions (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Transitions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    VersionId   UNIQUEIDENTIFIER NOT NULL,
    FromNodeId  UNIQUEIDENTIFIER NOT NULL,
    ToNodeId    UNIQUEIDENTIFIER NOT NULL,
    Label       NVARCHAR(120)    NULL,
    BranchType  NVARCHAR(20)     NOT NULL CONSTRAINT DF_Workflow_Transitions_BranchType DEFAULT (N'default'),
    SortOrder   INT              NOT NULL CONSTRAINT DF_Workflow_Transitions_SortOrder DEFAULT (0),

    CONSTRAINT FK_Workflow_Transitions_Version
        FOREIGN KEY (VersionId) REFERENCES Workflow.Versions (Id),
    CONSTRAINT FK_Workflow_Transitions_FromNode
        FOREIGN KEY (FromNodeId, VersionId) REFERENCES Workflow.Nodes (Id, VersionId),
    CONSTRAINT FK_Workflow_Transitions_ToNode
        FOREIGN KEY (ToNodeId, VersionId) REFERENCES Workflow.Nodes (Id, VersionId),
    CONSTRAINT CK_Workflow_Transitions_NoSelfLoop
        CHECK (FromNodeId <> ToNodeId),
    CONSTRAINT CK_Workflow_Transitions_BranchType
        CHECK (BranchType IN (N'default', N'true', N'false', N'parallel')),
    CONSTRAINT UQ_Workflow_Transitions_Edge
        UNIQUE (VersionId, FromNodeId, ToNodeId, BranchType)
);
GO

-- 1.5 Workflow.NodeAssignments — Approver resolution config (6 strategies)
CREATE TABLE Workflow.NodeAssignments (
    Id               UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_NodeAssignments PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    NodeId           UNIQUEIDENTIFIER NOT NULL,
    SourceType       NVARCHAR(40)     NOT NULL,
    TargetValue      NVARCHAR(120)    NULL,
    Priority         INT              NOT NULL CONSTRAINT DF_Workflow_NodeAssignments_Priority DEFAULT (1),
    FailIfUnresolved BIT              NOT NULL CONSTRAINT DF_Workflow_NodeAssignments_Fail DEFAULT (1),

    CONSTRAINT FK_Workflow_NodeAssignments_Node
        FOREIGN KEY (NodeId) REFERENCES Workflow.Nodes (Id),
    CONSTRAINT CK_Workflow_NodeAssignments_SourceType
        CHECK (SourceType IN (
            N'SpecificUser', N'SystemRole', N'ProjectRole',
            N'DepartmentHead', N'RequestOwnerManager', N'BusinessField'
        )),
    CONSTRAINT CK_Workflow_NodeAssignments_TargetRequired
        CHECK (
            SourceType IN (N'DepartmentHead', N'RequestOwnerManager')
            OR (TargetValue IS NOT NULL AND LEN(LTRIM(RTRIM(TargetValue))) > 0)
        )
);
GO

-- 1.6 Workflow.Conditions — Safe Condition Builder rules (allow-listed fields only)
CREATE TABLE Workflow.Conditions (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Conditions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    NodeId      UNIQUEIDENTIFIER NOT NULL,
    Combinator  NVARCHAR(8)      NOT NULL CONSTRAINT DF_Workflow_Conditions_Combinator DEFAULT (N'AND'),
    IsNegated   BIT              NOT NULL CONSTRAINT DF_Workflow_Conditions_IsNegated DEFAULT (0),
    RulesJson   NVARCHAR(MAX)    NOT NULL,
    UpdatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Conditions_UpdatedAt DEFAULT SYSUTCDATETIME(),

    CONSTRAINT FK_Workflow_Conditions_Node
        FOREIGN KEY (NodeId) REFERENCES Workflow.Nodes (Id),
    CONSTRAINT UQ_Workflow_Conditions_Node
        UNIQUE (NodeId),
    CONSTRAINT CK_Workflow_Conditions_Combinator
        CHECK (Combinator IN (N'AND', N'OR')),
    CONSTRAINT CK_Workflow_Conditions_RulesJson
        CHECK (ISJSON(RulesJson) = 1)
);
GO

-- 1.7 Workflow.Permissions — Role-based administration per Workflow Definition
CREATE TABLE Workflow.Permissions (
    Id            UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Permissions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    DefinitionId  UNIQUEIDENTIFIER NOT NULL,
    RoleName      NVARCHAR(80)     NOT NULL,
    CanView       BIT              NOT NULL CONSTRAINT DF_Workflow_Permissions_CanView DEFAULT (1),
    CanEdit       BIT              NOT NULL CONSTRAINT DF_Workflow_Permissions_CanEdit DEFAULT (0),
    CanValidate   BIT              NOT NULL CONSTRAINT DF_Workflow_Permissions_CanValidate DEFAULT (0),
    CanPublish    BIT              NOT NULL CONSTRAINT DF_Workflow_Permissions_CanPublish DEFAULT (0),
    CanArchive    BIT              NOT NULL CONSTRAINT DF_Workflow_Permissions_CanArchive DEFAULT (0),
    CanMonitor    BIT              NOT NULL CONSTRAINT DF_Workflow_Permissions_CanMonitor DEFAULT (1),

    CONSTRAINT FK_Workflow_Permissions_Definition
        FOREIGN KEY (DefinitionId) REFERENCES Workflow.Definitions (Id),
    CONSTRAINT UQ_Workflow_Permissions_DefRole
        UNIQUE (DefinitionId, RoleName)
);
GO

/* ============================================================================
   2. RUNTIME GROUP (7 tables)
   ============================================================================ */

-- 2.1 Workflow.Instances — Running/completed instances locked to a single VersionId
CREATE TABLE Workflow.Instances (
    Id             UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Instances PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Code           NVARCHAR(40)     NOT NULL CONSTRAINT UQ_Workflow_Instances_Code UNIQUE,
    DefinitionId   UNIQUEIDENTIFIER NOT NULL,
    VersionId      UNIQUEIDENTIFIER NOT NULL,
    Module         NVARCHAR(40)     NOT NULL,
    BusinessRef    NVARCHAR(80)     NOT NULL,
    BusinessTitle  NVARCHAR(300)    NOT NULL,
    RequesterId    NVARCHAR(64)     NOT NULL,
    RequesterDept  NVARCHAR(120)    NULL,
    ProjectCode    NVARCHAR(40)     NULL,
    PayloadJson    NVARCHAR(MAX)    NOT NULL,
    Status         NVARCHAR(24)     NOT NULL CONSTRAINT DF_Workflow_Instances_Status DEFAULT (N'Running'),
    CurrentNodeId  UNIQUEIDENTIFIER NULL,
    ErrorMessage   NVARCHAR(1000)   NULL,
    StartedAt      DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Instances_StartedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt      DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Instances_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CompletedAt    DATETIME2(3)     NULL,
    RowVersion     ROWVERSION       NOT NULL,

    CONSTRAINT FK_Workflow_Instances_VersionDef
        FOREIGN KEY (VersionId, DefinitionId) REFERENCES Workflow.Versions (Id, DefinitionId),
    CONSTRAINT FK_Workflow_Instances_CurrentNode
        FOREIGN KEY (CurrentNodeId, VersionId) REFERENCES Workflow.Nodes (Id, VersionId),
    CONSTRAINT UQ_Workflow_Instances_IdVersion
        UNIQUE (Id, VersionId),
    CONSTRAINT CK_Workflow_Instances_Module
        CHECK (Module IN (N'Inventory', N'Document', N'Project', N'Finance', N'HR', N'Work')),
    CONSTRAINT CK_Workflow_Instances_PayloadJson
        CHECK (ISJSON(PayloadJson) = 1),
    CONSTRAINT CK_Workflow_Instances_Status
        CHECK (Status IN (N'Running', N'Completed', N'Rejected', N'Returned', N'ConfigError', N'Cancelled'))
);
GO

-- 2.2 Workflow.NodeExecutions — Per-node execution trace for each Instance
CREATE TABLE Workflow.NodeExecutions (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_NodeExecutions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    InstanceId      UNIQUEIDENTIFIER NOT NULL,
    VersionId       UNIQUEIDENTIFIER NOT NULL,
    NodeId          UNIQUEIDENTIFIER NOT NULL,
    AttemptNo       INT              NOT NULL CONSTRAINT DF_Workflow_NodeExecutions_Attempt DEFAULT (1),
    Status          NVARCHAR(20)     NOT NULL,
    EvaluatedResult BIT              NULL,
    Detail          NVARCHAR(1000)   NULL,
    StartedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_NodeExecutions_StartedAt DEFAULT SYSUTCDATETIME(),
    FinishedAt      DATETIME2(3)     NULL,

    CONSTRAINT FK_Workflow_NodeExecutions_Instance
        FOREIGN KEY (InstanceId, VersionId) REFERENCES Workflow.Instances (Id, VersionId),
    CONSTRAINT FK_Workflow_NodeExecutions_Node
        FOREIGN KEY (NodeId, VersionId) REFERENCES Workflow.Nodes (Id, VersionId),
    CONSTRAINT CK_Workflow_NodeExecutions_Status
        CHECK (Status IN (N'Completed', N'Waiting', N'Error', N'Skipped')),
    CONSTRAINT CK_Workflow_NodeExecutions_Attempt
        CHECK (AttemptNo >= 1)
);
GO

-- 2.3 Workflow.Tasks — Pending/decided approval tasks resolved on the backend
CREATE TABLE Workflow.Tasks (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Tasks PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Code            NVARCHAR(40)     NOT NULL CONSTRAINT UQ_Workflow_Tasks_Code UNIQUE,
    InstanceId      UNIQUEIDENTIFIER NOT NULL,
    VersionId       UNIQUEIDENTIFIER NOT NULL,
    NodeId          UNIQUEIDENTIFIER NOT NULL,
    NodeExecutionId UNIQUEIDENTIFIER NOT NULL,
    AssigneeId      NVARCHAR(64)     NOT NULL,
    RoleLabel       NVARCHAR(120)    NULL,
    DelegatedFromId NVARCHAR(64)     NULL,
    Status          NVARCHAR(20)     NOT NULL CONSTRAINT DF_Workflow_Tasks_Status DEFAULT (N'Pending'),
    DueAt           DATETIME2(3)     NOT NULL,
    ReminderSentAt  DATETIME2(3)     NULL,
    DecidedAt       DATETIME2(3)     NULL,
    DecisionNote    NVARCHAR(1000)   NULL,
    CreatedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Tasks_CreatedAt DEFAULT SYSUTCDATETIME(),
    RowVersion      ROWVERSION       NOT NULL,

    CONSTRAINT FK_Workflow_Tasks_Instance
        FOREIGN KEY (InstanceId, VersionId) REFERENCES Workflow.Instances (Id, VersionId),
    CONSTRAINT FK_Workflow_Tasks_Node
        FOREIGN KEY (NodeId, VersionId) REFERENCES Workflow.Nodes (Id, VersionId),
    CONSTRAINT FK_Workflow_Tasks_NodeExecution
        FOREIGN KEY (NodeExecutionId) REFERENCES Workflow.NodeExecutions (Id),
    CONSTRAINT CK_Workflow_Tasks_Status
        CHECK (Status IN (N'Pending', N'Approved', N'Rejected', N'Returned', N'Delegated', N'Cancelled'))
);
GO

-- 2.4 Workflow.Approvals — Immutable final decision per Task
CREATE TABLE Workflow.Approvals (
    Id            UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Approvals PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TaskId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT UQ_Workflow_Approvals_Task UNIQUE,
    InstanceId    UNIQUEIDENTIFIER NOT NULL,
    NodeId        UNIQUEIDENTIFIER NOT NULL,
    ActorId       NVARCHAR(64)     NOT NULL,
    OnBehalfOfId  NVARCHAR(64)     NULL,
    Decision      NVARCHAR(20)     NOT NULL,
    Note          NVARCHAR(1000)   NULL,
    DecidedAt     DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Approvals_DecidedAt DEFAULT SYSUTCDATETIME(),

    CONSTRAINT FK_Workflow_Approvals_Task
        FOREIGN KEY (TaskId) REFERENCES Workflow.Tasks (Id),
    CONSTRAINT FK_Workflow_Approvals_Instance
        FOREIGN KEY (InstanceId) REFERENCES Workflow.Instances (Id),
    CONSTRAINT FK_Workflow_Approvals_Node
        FOREIGN KEY (NodeId) REFERENCES Workflow.Nodes (Id),
    CONSTRAINT CK_Workflow_Approvals_Decision
        CHECK (Decision IN (N'Approved', N'Rejected', N'Returned'))
);
GO

-- 2.5 Workflow.Histories — Append-only audit log
CREATE TABLE Workflow.Histories (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Histories PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    InstanceId  UNIQUEIDENTIFIER NOT NULL,
    ActorId     NVARCHAR(64)     NULL,
    ActorName   NVARCHAR(120)    NOT NULL,
    EventName   NVARCHAR(160)    NOT NULL,
    Detail      NVARCHAR(1000)   NULL,
    Tone        NVARCHAR(16)     NOT NULL CONSTRAINT DF_Workflow_Histories_Tone DEFAULT (N'neutral'),
    CreatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Histories_CreatedAt DEFAULT SYSUTCDATETIME(),

    CONSTRAINT FK_Workflow_Histories_Instance
        FOREIGN KEY (InstanceId) REFERENCES Workflow.Instances (Id),
    CONSTRAINT CK_Workflow_Histories_Tone
        CHECK (Tone IN (N'neutral', N'positive', N'warning', N'negative'))
);
GO

-- 2.6 Workflow.Delegations — Time-bound approval delegation rules
CREATE TABLE Workflow.Delegations (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_Delegations PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    FromUserId  NVARCHAR(64)     NOT NULL,
    ToUserId    NVARCHAR(64)     NOT NULL,
    Module      NVARCHAR(40)     NOT NULL CONSTRAINT DF_Workflow_Delegations_Module DEFAULT (N'All'),
    StartDate   DATE             NOT NULL,
    EndDate     DATE             NOT NULL,
    IsActive    BIT              NOT NULL CONSTRAINT DF_Workflow_Delegations_IsActive DEFAULT (1),
    Reason      NVARCHAR(300)    NULL,
    CreatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_Delegations_CreatedAt DEFAULT SYSUTCDATETIME(),

    CONSTRAINT CK_Workflow_Delegations_Module
        CHECK (Module IN (N'All', N'Inventory', N'Document', N'Project', N'Finance', N'HR', N'Work')),
    CONSTRAINT CK_Workflow_Delegations_DistinctUsers
        CHECK (FromUserId <> ToUserId),
    CONSTRAINT CK_Workflow_Delegations_DateRange
        CHECK (EndDate >= StartDate)
);
GO

-- 2.7 Workflow.OutboxEvents — Transactional Outbox for reliable event dispatch
CREATE TABLE Workflow.OutboxEvents (
    Id           UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workflow_OutboxEvents PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    InstanceId   UNIQUEIDENTIFIER NOT NULL,
    EventType    NVARCHAR(80)     NOT NULL,
    PayloadJson  NVARCHAR(MAX)    NOT NULL,
    Status       NVARCHAR(20)     NOT NULL CONSTRAINT DF_Workflow_OutboxEvents_Status DEFAULT (N'Pending'),
    RetryCount   INT              NOT NULL CONSTRAINT DF_Workflow_OutboxEvents_Retry DEFAULT (0),
    NextRetryAt  DATETIME2(3)     NULL,
    LastError    NVARCHAR(1000)   NULL,
    CreatedAt    DATETIME2(3)     NOT NULL CONSTRAINT DF_Workflow_OutboxEvents_CreatedAt DEFAULT SYSUTCDATETIME(),
    ProcessedAt  DATETIME2(3)     NULL,

    CONSTRAINT FK_Workflow_OutboxEvents_Instance
        FOREIGN KEY (InstanceId) REFERENCES Workflow.Instances (Id),
    CONSTRAINT CK_Workflow_OutboxEvents_PayloadJson
        CHECK (ISJSON(PayloadJson) = 1),
    CONSTRAINT CK_Workflow_OutboxEvents_Status
        CHECK (Status IN (N'Pending', N'Processing', N'Published', N'Failed')),
    CONSTRAINT CK_Workflow_OutboxEvents_RetryCount
        CHECK (RetryCount >= 0)
);
GO

/* ============================================================================
   3. PERFORMANCE INDEXES
   ============================================================================ */

-- My Tasks inbox (fast lookup for pending tasks ordered by SLA due time)
CREATE INDEX IX_Workflow_Tasks_MyInbox
    ON Workflow.Tasks (AssigneeId, DueAt)
    INCLUDE (Code, InstanceId, NodeId, RoleLabel, Status)
    WHERE Status = N'Pending';
GO

CREATE INDEX IX_Workflow_Tasks_Instance
    ON Workflow.Tasks (InstanceId, Status);
GO

-- Monitor & version isolation queries
CREATE INDEX IX_Workflow_Instances_VersionStatus
    ON Workflow.Instances (VersionId, Status)
    INCLUDE (Code, BusinessRef, BusinessTitle, RequesterId, ProjectCode, StartedAt);
GO

CREATE INDEX IX_Workflow_Instances_BusinessRef
    ON Workflow.Instances (Module, BusinessRef);
GO

CREATE INDEX IX_Workflow_NodeExecutions_Instance
    ON Workflow.NodeExecutions (InstanceId, StartedAt);
GO

CREATE INDEX IX_Workflow_Histories_Instance
    ON Workflow.Histories (InstanceId, CreatedAt DESC);
GO

CREATE INDEX IX_Workflow_Delegations_ActiveLookup
    ON Workflow.Delegations (FromUserId, Module, StartDate, EndDate)
    INCLUDE (ToUserId)
    WHERE IsActive = 1;
GO

-- Transactional Outbox worker polling
CREATE INDEX IX_Workflow_Outbox_Pending
    ON Workflow.OutboxEvents (Status, NextRetryAt, CreatedAt)
    WHERE Status IN (N'Pending', N'Failed');
GO

/* ============================================================================
   4. IMMUTABILITY TRIGGERS (Protect Published & Archived Versions)
   ============================================================================ */

-- Block edits to Published/Archived versions except Published -> Archived transition
CREATE TRIGGER Workflow.TR_Versions_ProtectPublished
ON Workflow.Versions
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM deleted d
        LEFT JOIN inserted i ON i.Id = d.Id
        WHERE d.Status IN (N'Published', N'Archived')
          AND (
              i.Id IS NULL                                              -- DELETE blocked
              OR d.Status = N'Archived'                                 -- Archived is completely frozen
              OR NOT (d.Status = N'Published' AND i.Status = N'Archived') -- Only Published -> Archived allowed
              OR i.VersionNumber <> d.VersionNumber
              OR i.DefinitionId <> d.DefinitionId
          )
    )
    BEGIN
        RAISERROR (N'Published or Archived workflow versions are immutable. Create a new Draft version instead.', 16, 1);
        ROLLBACK TRANSACTION;
    END
END;
GO

-- Block inserting/updating/deleting Nodes belonging to Published/Archived versions
CREATE TRIGGER Workflow.TR_Nodes_ProtectPublishedVersion
ON Workflow.Nodes
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM (
            SELECT VersionId FROM inserted
            UNION
            SELECT VersionId FROM deleted
        ) x
        INNER JOIN Workflow.Versions v ON v.Id = x.VersionId
        WHERE v.Status IN (N'Published', N'Archived')
    )
    BEGIN
        RAISERROR (N'Cannot modify nodes of a Published or Archived workflow version.', 16, 1);
        ROLLBACK TRANSACTION;
    END
END;
GO

-- Block inserting/updating/deleting Transitions belonging to Published/Archived versions
CREATE TRIGGER Workflow.TR_Transitions_ProtectPublishedVersion
ON Workflow.Transitions
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM (
            SELECT VersionId FROM inserted
            UNION
            SELECT VersionId FROM deleted
        ) x
        INNER JOIN Workflow.Versions v ON v.Id = x.VersionId
        WHERE v.Status IN (N'Published', N'Archived')
    )
    BEGIN
        RAISERROR (N'Cannot modify transitions of a Published or Archived workflow version.', 16, 1);
        ROLLBACK TRANSACTION;
    END
END;
GO

/* ============================================================================
   5. SAMPLE SEED — WF-MATERIAL-REQUEST (V2 Published)
   ============================================================================ */

BEGIN TRANSACTION;
BEGIN TRY
    DECLARE @DefId      UNIQUEIDENTIFIER = NEWID();
    DECLARE @Ver2Id     UNIQUEIDENTIFIER = NEWID();
    DECLARE @NStart     UNIQUEIDENTIFIER = NEWID();
    DECLARE @NSite      UNIQUEIDENTIFIER = NEWID();
    DECLARE @NCond10    UNIQUEIDENTIFIER = NEWID();
    DECLARE @NPM        UNIQUEIDENTIFIER = NEWID();
    DECLARE @NCond100   UNIQUEIDENTIFIER = NEWID();
    DECLARE @NDir       UNIQUEIDENTIFIER = NEWID();
    DECLARE @NNotify    UNIQUEIDENTIFIER = NEWID();
    DECLARE @NEnd       UNIQUEIDENTIFIER = NEWID();

    INSERT INTO Workflow.Definitions (Id, Code, Name, Description, Module, CreatedBy)
    VALUES (
        @DefId,
        N'WF-MATERIAL-REQUEST',
        N'Quy trình duyệt đề xuất vật tư',
        N'Phê duyệt phân cấp theo giá trị đề xuất vật tư (< 10tr, 10–100tr, >= 100tr VND).',
        N'Inventory',
        N'Admin'
    );

    -- Insert as Draft first so immutability triggers allow node/transition seeding
    INSERT INTO Workflow.Versions (Id, DefinitionId, VersionNumber, Status, ChangeNote, CreatedBy)
    VALUES (
        @Ver2Id, @DefId, 2, N'Draft',
        N'Ngưỡng duyệt >= 10 triệu (GĐ dự án) và >= 100 triệu (GĐ công ty).',
        N'Admin'
    );

    INSERT INTO Workflow.Nodes (Id, VersionId, Code, NodeType, Title, PosX, PosY, SlaHours, OverdueAction, CompletionAction, EndOutcome)
    VALUES
        (@NStart,   @Ver2Id, N'START',      N'Start',        N'Bắt đầu đề xuất',        48,  208, NULL, NULL,        NULL,       NULL),
        (@NSite,    @Ver2Id, N'APPR_SITE',  N'Approval',     N'Trưởng công trường duyệt', 272, 192, 12, N'Remind',   N'Advance', NULL),
        (@NCond10,  @Ver2Id, N'COND_10M',   N'Condition',    N'Kiểm tra >= 10 triệu',   544, 192, NULL, NULL,        NULL,       NULL),
        (@NPM,      @Ver2Id, N'APPR_PM',    N'Approval',     N'Giám đốc dự án duyệt',   816,  80, 24, N'Escalate', N'Advance', NULL),
        (@NCond100, @Ver2Id, N'COND_100M',  N'Condition',    N'Kiểm tra >= 100 triệu',  816, 256, NULL, NULL,        NULL,       NULL),
        (@NDir,     @Ver2Id, N'APPR_DIR',   N'Approval',     N'Giám đốc công ty duyệt', 1088, 256, 48, N'FlagOverdue', N'Advance', NULL),
        (@NNotify,  @Ver2Id, N'NOTIFY_OK',  N'Notification', N'Thông báo kết quả duyệt', 1088, 80, NULL, NULL,        NULL,       NULL),
        (@NEnd,     @Ver2Id, N'END_OK',     N'End',          N'Kết thúc (Hoàn tất)',    1344, 160, NULL, NULL,        NULL,       N'Approved');

    INSERT INTO Workflow.NodeAssignments (NodeId, SourceType, TargetValue, FailIfUnresolved)
    VALUES
        (@NSite, N'ProjectRole', N'Site Lead',        1),
        (@NPM,   N'ProjectRole', N'Project Manager',  1),
        (@NDir,  N'SystemRole',  N'Company Director', 1);

    INSERT INTO Workflow.Conditions (NodeId, Combinator, IsNegated, RulesJson)
    VALUES
        (@NCond10,  N'AND', 0, N'[{"field":"Request.TotalAmount","operator":"GreaterThanOrEqual","value":10000000}]'),
        (@NCond100, N'AND', 0, N'[{"field":"Request.TotalAmount","operator":"GreaterThanOrEqual","value":100000000}]');

    INSERT INTO Workflow.Transitions (VersionId, FromNodeId, ToNodeId, Label, BranchType, SortOrder)
    VALUES
        (@Ver2Id, @NStart,   @NSite,    NULL,               N'default', 1),
        (@Ver2Id, @NSite,    @NCond10,  N'Đạt',             N'default', 2),
        (@Ver2Id, @NCond10,  @NPM,      N'TRUE (>= 10tr)',  N'true',    3),
        (@Ver2Id, @NCond10,  @NNotify,  N'FALSE (< 10tr)',  N'false',   4),
        (@Ver2Id, @NPM,      @NCond100, N'Đã duyệt',        N'default', 5),
        (@Ver2Id, @NCond100, @NDir,     N'TRUE (>= 100tr)', N'true',    6),
        (@Ver2Id, @NCond100, @NNotify,  N'FALSE (< 100tr)', N'false',   7),
        (@Ver2Id, @NDir,     @NNotify,  N'Đã duyệt',        N'default', 8),
        (@Ver2Id, @NNotify,  @NEnd,     NULL,               N'default', 9);

    INSERT INTO Workflow.Permissions (DefinitionId, RoleName, CanView, CanEdit, CanValidate, CanPublish, CanArchive, CanMonitor)
    VALUES
        (@DefId, N'Admin',            1, 1, 1, 1, 1, 1),
        (@DefId, N'Company Director', 1, 0, 1, 1, 1, 1),
        (@DefId, N'Inventory Manager',1, 1, 1, 0, 0, 1);

    -- Publish after validation passes
    UPDATE Workflow.Versions
    SET Status      = N'Published',
        ValidatedAt = SYSUTCDATETIME(),
        PublishedAt = SYSUTCDATETIME(),
        PublishedBy = N'Phạm Thu Hà'
    WHERE Id = @Ver2Id;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
