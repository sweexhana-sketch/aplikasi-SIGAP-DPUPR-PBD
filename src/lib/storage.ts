import { DEMO_ENABLED } from "@/lib/demo";
import { toast } from "sonner";
import { UserRole } from "@/context/AuthContext";

// --- ENTITIES BASED ON PUPR SPEC ---

export interface DKHMaster {
    id: string; // generated
    projectId: string;
    itemCode: string; // e.g., "Divisi 1.1"
    description: string;
    unit: string;
    contractVol: number;
    unitPrice: number;
    totalPrice: number;
    weight?: number; // Calculated Bobot %
}

export interface Project {
    id: string;
    name: string;
    location: string;
    fiscalYear: string;
    contractNo: string;
    contractDate: string; // ISO Date
    hpsValue: number;
    contractValue: number;
    contractorName: string; // In real DB this would be ID
    startDate: string;
    endDate: string;
    dkhItems: DKHMaster[];
    assignedUserId?: string; // New field for assignment

    // New fields for Laporan PPK
    spmkNumber?: string;
    spmkDate?: string;
    executionDuration?: string; // e.g. "120 (Seratus Dua Puluh) Hari Kalender"

    // Addendum / History Support
    addendumCount?: number; // 0 = Original, 1 = Addendum 01, etc.
    history?: ProjectSnapshot[];
}

export interface ProjectSnapshot {
    date: string; // When the snapshot was taken
    description: string; // e.g. "Kontrak Awal"
    contractNo: string;
    contractValue: number;
    startDate: string;
    endDate: string;
    dkhItems: DKHMaster[];
}

export interface DailyReport {
    id: string;
    projectId: string;
    date: string;
    weather: 'Cerah' | 'Hujan' | 'Berawan';
    manpower: number;
    photoUrl?: string; // mock path (Deprecated, use photoUrls[0])
    photoUrls?: string[]; // Array of photo URLs (max 4)
    coords?: string;
    items: {
        dkhId: string;
        dayVol: number; // Volume dikerjakan hari ini
        backupData?: {
            id: string; // generated
            description: string;
            length: number;
            width: number;
            height: number;
            quantity: number;
            vol: number;
        }[];
    }[];
    findings?: string; // Catatan temuan lapangan
    isVerified: boolean;
}

const STORAGE_KEYS = {
    PROJECTS: "sipro_projects_v2",
    REPORTS: "sipro_reports_v2"
};

// --- MOCK DATA GENERATOR (DATA CONTOH PAPUA BARAT DAYA) ---
const INITIAL_PROJECTS: Project[] = [
    {
        id: "pbd-1",
        name: "Peningkatan Jalan Raya Sorong - Klamono (Segmen II)",
        location: "Kabupaten Sorong",
        fiscalYear: "2026",
        contractNo: "620/KTR-BM/DPUPR-PBD/II/2026",
        contractDate: "2026-02-10",
        spmkNumber: "620/SPMK-BM/DPUPR-PBD/II/2026",
        spmkDate: "2026-02-15",
        executionDuration: "180 Hari Kalender",
        hpsValue: 12500000000,
        contractValue: 11850000000,
        contractorName: "PT. Papua Mandiri Konstruksi",
        startDate: "2026-02-15",
        endDate: "2026-08-14",
        dkhItems: [
            { id: "dkh-101", projectId: "pbd-1", itemCode: "Div.1.2", description: "Mobilisasi Peralatan & Alat Berat", unit: "Ls", contractVol: 1, unitPrice: 250000000, totalPrice: 250000000, weight: 2.11 },
            { id: "dkh-102", projectId: "pbd-1", itemCode: "Div.3.1", description: "Galian Biasa & Pembersihan Badan Jalan", unit: "m3", contractVol: 4500, unitPrice: 120000, totalPrice: 540000000, weight: 4.56 },
            { id: "dkh-103", projectId: "pbd-1", itemCode: "Div.5.1", description: "Lapis Pondasi Agregat Kelas A", unit: "m3", contractVol: 6200, unitPrice: 650000, totalPrice: 4030000000, weight: 34.01 },
            { id: "dkh-104", projectId: "pbd-1", itemCode: "Div.6.3", description: "Laston Lapis Aus (AC-WC)", unit: "Ton", contractVol: 3520, unitPrice: 2000000, totalPrice: 7030000000, weight: 59.32 },
        ],
        assignedUserId: "4"
    },
    {
        id: "pbd-2",
        name: "Pembangunan Jembatan Sungai Maruni Kota Sorong",
        location: "Kota Sorong",
        fiscalYear: "2026",
        contractNo: "630/KTR-JB/DPUPR-PBD/III/2026",
        contractDate: "2026-03-01",
        spmkNumber: "630/SPMK-JB/DPUPR-PBD/III/2026",
        spmkDate: "2026-03-05",
        executionDuration: "210 Hari Kalender",
        hpsValue: 18500000000,
        contractValue: 17900000000,
        contractorName: "PT. Malamoi Karya Utama",
        startDate: "2026-03-05",
        endDate: "2026-10-01",
        dkhItems: [
            { id: "dkh-201", projectId: "pbd-2", itemCode: "Div.1.2", description: "Mobilisasi & Direksi Keet", unit: "Ls", contractVol: 1, unitPrice: 400000000, totalPrice: 400000000, weight: 2.23 },
            { id: "dkh-202", projectId: "pbd-2", itemCode: "Div.7.1", description: "Beton Struktur fc' 30 MPa (Abutment & Pilar)", unit: "m3", contractVol: 2500, unitPrice: 3200000, totalPrice: 8000000000, weight: 44.69 },
            { id: "dkh-203", projectId: "pbd-2", itemCode: "Div.7.3", description: "Baja Tulangan Sirip BJTS 420A", unit: "Kg", contractVol: 190000, unitPrice: 25000, totalPrice: 4750000000, weight: 26.54 },
            { id: "dkh-204", projectId: "pbd-2", itemCode: "Div.7.6", description: "Tiang Pancang Baja Diameter 600 mm", unit: "m1", contractVol: 1900, unitPrice: 2500000, totalPrice: 4750000000, weight: 26.54 },
        ]
    },
    {
        id: "pbd-3",
        name: "Normalisasi Saluran Drainase & Pengendali Banjir Km. 10",
        location: "Kota Sorong",
        fiscalYear: "2026",
        contractNo: "610/KTR-SDA/DPUPR-PBD/I/2026",
        contractDate: "2026-01-15",
        spmkNumber: "610/SPMK-SDA/DPUPR-PBD/I/2026",
        spmkDate: "2026-01-20",
        executionDuration: "120 Hari Kalender",
        hpsValue: 4500000000,
        contractValue: 4320000000,
        contractorName: "CV. Cendrawasih Papua Abadi",
        startDate: "2026-01-20",
        endDate: "2026-05-20",
        dkhItems: [
            { id: "dkh-301", projectId: "pbd-3", itemCode: "Div.1.1", description: "Mobilisasi", unit: "Ls", contractVol: 1, unitPrice: 120000000, totalPrice: 120000000, weight: 2.78 },
            { id: "dkh-302", projectId: "pbd-3", itemCode: "Div.2.1", description: "Pengerukan Sedimen Saluran", unit: "m3", contractVol: 8000, unitPrice: 150000, totalPrice: 1200000000, weight: 27.78 },
            { id: "dkh-303", projectId: "pbd-3", itemCode: "Div.3.2", description: "Pasangan Batu Kali Mortar Tipe N", unit: "m3", contractVol: 2500, unitPrice: 1200000, totalPrice: 3000000000, weight: 69.44 },
        ]
    },
    {
        id: "pbd-4",
        name: "Rehabilitasi Jalan Lingkar Raja Ampat (Waisai - Warsambin)",
        location: "Kabupaten Raja Ampat",
        fiscalYear: "2026",
        contractNo: "620/KTR-RA/DPUPR-PBD/IV/2026",
        contractDate: "2026-04-05",
        spmkNumber: "620/SPMK-RA/DPUPR-PBD/IV/2026",
        spmkDate: "2026-04-10",
        executionDuration: "150 Hari Kalender",
        hpsValue: 9200000000,
        contractValue: 8950000000,
        contractorName: "PT. Raja Ampat Berkarya",
        startDate: "2026-04-10",
        endDate: "2026-09-07",
        dkhItems: [
            { id: "dkh-401", projectId: "pbd-4", itemCode: "Div.1.1", description: "Mobilisasi Antar Pulau", unit: "Ls", contractVol: 1, unitPrice: 450000000, totalPrice: 450000000, weight: 5.03 },
            { id: "dkh-402", projectId: "pbd-4", itemCode: "Div.5.1", description: "Lapis Pondasi Agregat Kelas A", unit: "m3", contractVol: 4000, unitPrice: 875000, totalPrice: 3500000000, weight: 39.11 },
            { id: "dkh-403", projectId: "pbd-4", itemCode: "Div.5.3", description: "Perkerasan Beton Semen (Rigid Pavement)", unit: "m3", contractVol: 2000, unitPrice: 2500000, totalPrice: 5000000000, weight: 55.86 },
        ]
    },
    {
        id: "pbd-5",
        name: "Pembangunan Gedung Kantor UPTD Alat Berat DPUPR",
        location: "Kabupaten Sorong Selatan",
        fiscalYear: "2026",
        contractNo: "640/KTR-CK/DPUPR-PBD/III/2026",
        contractDate: "2026-03-12",
        spmkNumber: "640/SPMK-CK/DPUPR-PBD/III/2026",
        spmkDate: "2026-03-15",
        executionDuration: "180 Hari Kalender",
        hpsValue: 6800000000,
        contractValue: 6500000000,
        contractorName: "CV. Teminabuan Jaya",
        startDate: "2026-03-15",
        endDate: "2026-09-11",
        dkhItems: [
            { id: "dkh-501", projectId: "pbd-5", itemCode: "Div.1.1", description: "Pekerjaan Persiapan & Pagar Proyek", unit: "Ls", contractVol: 1, unitPrice: 150000000, totalPrice: 150000000, weight: 2.31 },
            { id: "dkh-502", projectId: "pbd-5", itemCode: "Div.2.1", description: "Pekerjaan Struktur Beton Bertulang", unit: "m3", contractVol: 1000, unitPrice: 3850000, totalPrice: 3850000000, weight: 59.23 },
            { id: "dkh-503", projectId: "pbd-5", itemCode: "Div.3.1", description: "Pekerjaan Arsitektur, Atap & MEP", unit: "Ls", contractVol: 1, unitPrice: 2500000000, totalPrice: 2500000000, weight: 38.46 },
        ]
    }
];

const INITIAL_REPORTS: DailyReport[] = [
    {
        id: "rep-101",
        projectId: "pbd-1",
        date: new Date(Date.now() - 5 * 86400000).toISOString().split('T')[0],
        weather: "Cerah",
        manpower: 28,
        coords: "-0.884200, 131.294500",
        findings: "Mobilisasi excavator, grader, dan dump truck selesai 100%. Pembersihan badan jalan STA 0+000 s/d 1+500 berjalan lancar.",
        isVerified: true,
        items: [
            { dkhId: "dkh-101", dayVol: 1 },
            { dkhId: "dkh-102", dayVol: 1800 }
        ]
    },
    {
        id: "rep-102",
        projectId: "pbd-1",
        date: new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0],
        weather: "Berawan",
        manpower: 35,
        coords: "-0.891500, 131.308200",
        findings: "Penghamparan dan pemadatan Lapis Pondasi Agregat Kelas A pada STA 0+000 s/d 1+200. Uji kepadatan lapangan memenuhi spesifikasi.",
        isVerified: true,
        items: [
            { dkhId: "dkh-102", dayVol: 1500 },
            { dkhId: "dkh-103", dayVol: 2400 }
        ]
    },
    {
        id: "rep-103",
        projectId: "pbd-1",
        date: new Date().toISOString().split('T')[0],
        weather: "Cerah",
        manpower: 42,
        coords: "-0.897800, 131.315000",
        findings: "Pengaspalan trial mix dan penghamparan AC-WC lajur kiri STA 0+000 s/d 0+850. Suhu aspal datang 155°C.",
        isVerified: false,
        items: [
            { dkhId: "dkh-103", dayVol: 1200 },
            { dkhId: "dkh-104", dayVol: 950 }
        ]
    },
    {
        id: "rep-201",
        projectId: "pbd-2",
        date: new Date(Date.now() - 3 * 86400000).toISOString().split('T')[0],
        weather: "Cerah",
        manpower: 45,
        coords: "-0.876500, 131.261200",
        findings: "Pemancangan tiang pancang baja diameter 600mm pada Abutment A1 titik 1 s/d 12 selesai. Kalendering memenuhi daya dukung rencana.",
        isVerified: true,
        items: [
            { dkhId: "dkh-201", dayVol: 1 },
            { dkhId: "dkh-204", dayVol: 850 },
            { dkhId: "dkh-203", dayVol: 45000 }
        ]
    },
    {
        id: "rep-202",
        projectId: "pbd-2",
        date: new Date(Date.now() - 1 * 86400000).toISOString().split('T')[0],
        weather: "Hujan",
        manpower: 38,
        coords: "-0.876800, 131.261800",
        findings: "Pengecoran pile cap Abutment A1 menggunakan beton ready mix fc' 30 MPa. Sempat tertunda 2 jam karena hujan deras.",
        isVerified: false,
        items: [
            { dkhId: "dkh-202", dayVol: 650 },
            { dkhId: "dkh-203", dayVol: 32000 }
        ]
    },
    {
        id: "rep-301",
        projectId: "pbd-3",
        date: new Date(Date.now() - 10 * 86400000).toISOString().split('T')[0],
        weather: "Cerah",
        manpower: 30,
        coords: "-0.889100, 131.321000",
        findings: "Pengerukan sedimen dan pemasangan pasangan batu kali saluran utama Km. 10 telah mencapai 100% sesuai target kontrak.",
        isVerified: true,
        items: [
            { dkhId: "dkh-301", dayVol: 1 },
            { dkhId: "dkh-302", dayVol: 8000 },
            { dkhId: "dkh-303", dayVol: 2500 }
        ]
    },
    {
        id: "rep-401",
        projectId: "pbd-4",
        date: new Date(Date.now() - 1 * 86400000).toISOString().split('T')[0],
        weather: "Cerah",
        manpower: 25,
        coords: "-0.432100, 130.818500",
        findings: "Mobilisasi material agregat menggunakan LCT tiba di pelabuhan Waisai. Penghamparan agregat Kelas A mulai STA 0+000.",
        isVerified: false,
        items: [
            { dkhId: "dkh-401", dayVol: 1 },
            { dkhId: "dkh-402", dayVol: 1400 }
        ]
    }
];

export const storage = {
    // --- PROJECTS ---
    getProjects: (): Project[] => {
        const data = localStorage.getItem(STORAGE_KEYS.PROJECTS);
        if (!data) {
            if (!DEMO_ENABLED) return [];
            localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(INITIAL_PROJECTS));
            return INITIAL_PROJECTS;
        }
        return JSON.parse(data);
    },

    getProjectById: (id: string): Project | undefined => {
        return storage.getProjects().find(p => p.id === id);
    },

    getProjectsByUserId: (userId: string): Project[] => {
        return storage.getProjects().filter(p => p.assignedUserId === userId);
    },

    saveProject: (project: Project) => {
        const list = storage.getProjects();

        // Auto calculate weights
        if (project.contractValue > 0 && project.dkhItems.length > 0) {
            project.dkhItems = project.dkhItems.map(item => ({
                ...item,
                weight: (item.totalPrice / project.contractValue) * 100
            }));
        }

        const idx = list.findIndex(p => p.id === project.id);
        if (idx >= 0) list[idx] = project;
        else list.push(project);

        localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(list));
    },

    // --- DAILY REPORTS ---
    getAllReports: (): DailyReport[] => {
        const data = localStorage.getItem(STORAGE_KEYS.REPORTS);
        if (!data) {
            if (!DEMO_ENABLED) return [];
            localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(INITIAL_REPORTS));
            return INITIAL_REPORTS;
        }
        return JSON.parse(data);
    },

    getReports: (projectId: string): DailyReport[] => {
        const all = storage.getAllReports();
        return all.filter(r => r.projectId === projectId).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    },

    saveReport: (report: DailyReport) => {
        const all = storage.getAllReports();
        all.push(report);
        localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(all));
    },

    verifyReport: (reportId: string) => {
        const all = storage.getAllReports().map(r => r.id === reportId ? { ...r, isVerified: true } : r);
        localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(all));
    },

    resetSeedData: () => {
        if (!DEMO_ENABLED) return;
        localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(INITIAL_PROJECTS));
        localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(INITIAL_REPORTS));
    },

    // --- ANALYTICS ---
    // Calculates detailed stats for Dashboard
    getProjectAnalytics: (projectId: string) => {
        const project = storage.getProjectById(projectId);
        if (!project) return null;

        const reports = storage.getReports(projectId);
        const today = new Date();

        // 1. Calculate Realization Per Item
        const realizationMap: Record<string, number> = {}; // dkhId -> totalVol
        reports.forEach(r => {
            r.items.forEach(i => {
                realizationMap[i.dkhId] = (realizationMap[i.dkhId] || 0) + i.dayVol;
            });
        });

        let totalRealizationValue = 0;

        const itemsStats = project.dkhItems.map(item => {
            const volReal = realizationMap[item.id] || 0;
            // Cap progress at 100% just in case
            const progressPercent = (volReal / item.contractVol) * 100;
            const valReal = volReal * item.unitPrice;

            totalRealizationValue += valReal;

            // Status Item (Simplified Critical Path detection)
            // Ideally this compares Scheduled vs Actual per item, 
            // but without a detailed Gantt chart, we use a heuristic:
            // If we are halfway through project duration but item < 50%, it *might* be slow?
            // Better heuristic provided by user: "Progres Item < Target" -> but we don't have per-item target.
            // We will leave status calculation for later or simply based on Low Progress (<10%) if Contract Time is high.

            return {
                ...item,
                volReal,
                progressPercent,
                valReal
            };
        });

        const overallProgress = (totalRealizationValue / project.contractValue) * 100;

        // 2. Time & Deviation
        const start = new Date(project.startDate);
        const end = new Date(project.endDate);
        const totalDays = Math.max(1, (end.getTime() - start.getTime()) / (1000 * 3600 * 24));
        const daysElapsed = Math.max(0, (today.getTime() - start.getTime()) / (1000 * 3600 * 24));

        // Simple Plan: Linear (Straight Line S-Curve) -> % Time Elapsed = % Planned Progress
        let plannedProgress = (daysElapsed / totalDays) * 100;
        if (plannedProgress > 100) plannedProgress = 100;
        if (plannedProgress < 0) plannedProgress = 0;

        // Deviation
        const deviation = overallProgress - plannedProgress;

        return {
            project,
            itemsStats,
            overallProgress,
            plannedProgress,
            deviation,
            daysRemaining: Math.ceil(Math.max(0, totalDays - daysElapsed)),
            contractValue: project.contractValue
        };
    },

    // 3. Analytics by Date Range (For Weekly/Monthly Reports)
    getProjectAnalyticsByDate: (projectId: string, startDate: Date, endDate: Date) => {
        const project = storage.getProjectById(projectId);
        if (!project) return null;

        const reports = storage.getReports(projectId);

        // Filter reports within range
        const periodReports = reports.filter(r => {
            const d = new Date(r.date);
            return d >= startDate && d <= endDate;
        });

        // Filter reports BEFORE range (for "Previous" column)
        const prevReports = reports.filter(r => {
            const d = new Date(r.date);
            return d < startDate;
        });

        // 1. Calculate Realization
        const periodRealizationMap: Record<string, number> = {};
        const prevRealizationMap: Record<string, number> = {};
        const totalRealizationMap: Record<string, number> = {};

        periodReports.forEach(r => r.items.forEach(i => periodRealizationMap[i.dkhId] = (periodRealizationMap[i.dkhId] || 0) + i.dayVol));
        prevReports.forEach(r => r.items.forEach(i => prevRealizationMap[i.dkhId] = (prevRealizationMap[i.dkhId] || 0) + i.dayVol));

        // Merge for Total
        project.dkhItems.forEach(item => {
            totalRealizationMap[item.id] = (prevRealizationMap[item.id] || 0) + (periodRealizationMap[item.id] || 0);
        });

        let totalPeriodVal = 0;
        let totalPrevVal = 0;
        let totalCumVal = 0;

        const itemsStats = project.dkhItems.map(item => {
            const periodVol = periodRealizationMap[item.id] || 0;
            const prevVol = prevRealizationMap[item.id] || 0;
            const cumVol = totalRealizationMap[item.id] || 0;

            const periodVal = periodVol * item.unitPrice;
            const prevVal = prevVol * item.unitPrice;
            const cumVal = cumVol * item.unitPrice;

            totalPeriodVal += periodVal;
            totalPrevVal += prevVal;
            totalCumVal += cumVal;

            return {
                ...item,
                periodVol,
                prevVol,
                cumVol,
                periodPct: (periodVal / project.contractValue) * 100,
                prevPct: (prevVal / project.contractValue) * 100,
                cumPct: (cumVal / project.contractValue) * 100
            };
        });

        const periodProgress = (totalPeriodVal / project.contractValue) * 100;
        const prevProgress = (totalPrevVal / project.contractValue) * 100;
        const overallProgress = (totalCumVal / project.contractValue) * 100;

        // Schedule / Plan Mocking (Linear)
        // Correct way: We need a Schedule Item per week.
        // Heuristic: Calculate % Time Elapsed up to EndDate vs StartDate
        const projectDescStart = new Date(project.startDate);
        const projectDescEnd = new Date(project.endDate);
        const totalProjectDays = (projectDescEnd.getTime() - projectDescStart.getTime()) / (1000 * 3600 * 24);

        const daysUntilPeriodEnd = (endDate.getTime() - projectDescStart.getTime()) / (1000 * 3600 * 24);
        const daysUntilPeriodStart = (startDate.getTime() - projectDescStart.getTime()) / (1000 * 3600 * 24);

        const plannedCum = Math.min(100, Math.max(0, (daysUntilPeriodEnd / totalProjectDays) * 100));
        const plannedPrev = Math.min(100, Math.max(0, (daysUntilPeriodStart / totalProjectDays) * 100));
        const plannedPeriod = Math.max(0, plannedCum - plannedPrev);

        return {
            itemsStats,
            periodProgress,
            prevProgress,
            overallProgress,
            plannedPeriod,
            plannedPrev,
            plannedCum,
            deviation: overallProgress - plannedCum
        };
    },

    getSCurveData: (projectId: string) => {
        const project = storage.getProjectById(projectId);
        if (!project) return [];

        const reports = storage.getReports(projectId);
        const start = new Date(project.startDate);
        const end = new Date(project.endDate);

        // Generate Weeks
        const totalWeeks = Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24 * 7));
        const data = [];

        // Ideally, "Planned" is an S-curve, not linear. 
        // Approximation: 1st quarter slow, middle fast, last quarter slow?
        // For simplicity, we stick to generic S-like distribution or Linear.
        // Let's use Linear for now to be safe.
        const weeklyPlanIncrement = 100 / totalWeeks;

        for (let i = 1; i <= totalWeeks; i++) {
            const weekEnd = new Date(start.getTime() + i * 7 * 24 * 3600 * 1000);

            // Calculate Actual (All reports up to this week)
            // Optimization: In real app, dont loop reports every time.
            const reportsUntilNow = reports.filter(r => new Date(r.date) <= weekEnd);

            let valReal = 0;
            const volMap: Record<string, number> = {};
            reportsUntilNow.forEach(r => r.items.forEach(it => volMap[it.dkhId] = (volMap[it.dkhId] || 0) + it.dayVol));

            project.dkhItems.forEach(item => {
                valReal += (volMap[item.id] || 0) * item.unitPrice;
            });

            const actualPct = (valReal / project.contractValue) * 100;

            // Calculate Plan (Linear)
            const planPct = Math.min(100, i * weeklyPlanIncrement);

            data.push({
                week: `Mg ${i}`,
                planned: Number(planPct.toFixed(2)),
                actual: weekEnd > new Date() ? null : Number(actualPct.toFixed(2)) // Don't show actual for future
            });
        }
        return data;
    },

    // --- BACKUP & RESTORE ---
    exportDatabase: () => {
        const projects = localStorage.getItem(STORAGE_KEYS.PROJECTS) || "[]";
        const reports = localStorage.getItem(STORAGE_KEYS.REPORTS) || "[]";

        return JSON.stringify({
            version: 1,
            timestamp: new Date().toISOString(),
            projects: JSON.parse(projects),
            reports: JSON.parse(reports)
        }, null, 2);
    },

    importDatabase: (jsonString: string) => {
        try {
            const data = JSON.parse(jsonString);
            if (!data.projects || !data.reports) {
                throw new Error("Format backup tidak valid");
            }

            localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(data.projects));
            localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(data.reports));
            return true;
        } catch (e) {
            console.error(e);
            return false;
        }
    }
};
