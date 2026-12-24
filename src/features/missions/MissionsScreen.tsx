'use client';

import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Plus,
  Search,
  Check,
  Trash2,
  X,
  MapPin,
  Calendar,
  Send,
  CheckSquare,
  Square,
  Loader2,
} from 'lucide-react';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';
import { useUIStore } from '@/store/ui.store';
import { useDialogsStore } from '@/store/dialogs.store';
import { Avatar } from '@/components/ui/Avatar';
import { getPeerAvatarSync } from '@/services/telegram.real';
import { toast } from '@/components/ui/Toast';
import nchadsContacts from '@/features/nchads/nchadsContacts.json';

type MissionStatus = 'Planned' | 'In Progress' | 'Submitted' | 'Approved';

interface CapaItem {
  id: string;
  issue: string;
  owner: string;
  dueDate: string;
  status: 'Open' | 'Resolved';
}

interface PersonBadge {
  name: string;
  avatarColor?: string;
  avatarLetters?: string;
  peerId?: number;
  photoId?: string;
}

interface MissionTask {
  id: string;
  text: string;
  done: boolean;
}

interface MissionItem {
  id: string;
  title: string;
  location: string;
  dateRange: string;
  budgetCode?: string;
  notes?: string;
  status?: MissionStatus;
  statusUpdatedAt?: number;
  checkIn?: string;
  evidencePhotos?: string[];
  capaItems?: CapaItem[];
  tasks: MissionTask[];
  peopleMet?: string[];
  teamMembers?: PersonBadge[];
  activities?: string[];
  achieved?: string;
  issues?: string;
  bannerUrl?: string;
  createdAt: number;
}

interface MissionChannel {
  channelId: number;
  accessHash: string;
  title: string;
}

const MISSIONS_KEY = 'tg_missions_v1';
const MISSION_CHANNEL_KEY = 'tg_mission_channel_v1';
const GEMINI_MODEL = 'gemini-2.5-flash';

interface GeminiKeyEntry {
  id: string;
  key: string;
}

function resolveGeminiKeys(): GeminiKeyEntry[] {
  const s = useUIStore.getState();
  const enabled = (s.geminiKeys || [])
    .filter((k) => k.enabled && k.key?.trim())
    .map((k) => ({ id: k.id, key: k.key.trim() }));
  const active = enabled.find((k) => k.id === s.activeGeminiKeyId);
  const ordered = active ? [active, ...enabled.filter((k) => k.id !== active.id)] : enabled;
  const addUnique = (key?: string) => {
    const clean = key?.trim();
    if (clean && !ordered.some((k) => k.key === clean)) ordered.push({ id: '', key: clean });
  };
  addUnique(s.aiApiKey);
  addUnique(typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_GEMINI_API_KEY : '');
  return ordered;
}

async function callGeminiGenerate(body: Record<string, unknown>): Promise<any> {
  const keys = resolveGeminiKeys();
  if (keys.length === 0) throw new Error('Gemini API Key missing. Configure it in Settings.');
  let lastStatus = 0;
  for (const { id, key } of keys) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
    if (res.ok) {
      if (id) {
        const store = useUIStore.getState();
        if (store.activeGeminiKeyId !== id) store.setActiveGeminiKey(id);
      }
      return res.json();
    }
    lastStatus = res.status;
    const errText = await res.text().catch(() => '');
    console.error('Gemini request failed', res.status, errText.slice(0, 300));
    if (res.status !== 429 && res.status !== 500 && res.status !== 503) break;
  }
  throw new Error(`Gemini API error (${lastStatus})`);
}

// Gemini thinking models may return `thought` parts before/alongside the answer,
// so the answer text must be collected from every non-thought text part.
function extractGeminiText(data: any): string {
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts;
  if (Array.isArray(parts)) {
    const answer = parts
      .filter((p: any) => p && p.thought !== true && typeof p.text === 'string')
      .map((p: any) => p.text)
      .join('')
      .trim();
    if (answer) return answer;
  }
  if (data?.promptFeedback?.blockReason) {
    throw new Error(`AI blocked (${data.promptFeedback.blockReason})`);
  }
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') {
    throw new Error(`AI stopped (${candidate.finishReason})`);
  }
  throw new Error('Empty AI response');
}

function stripFence(raw: string): string {
  const fence = raw.trim().match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fence ? fence[1].trim() : raw.trim();
}

function parseJsonObject(raw: string): Record<string, unknown> {
  let text = stripFence(raw);
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end > start) text = text.slice(start, end + 1);
  return JSON.parse(text) as Record<string, unknown>;
}

function parseChecklistResponse(raw: string): string[] {
  let text = stripFence(raw);
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start !== -1 && end > start) text = text.slice(start, end + 1);

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const nested =
      Object.values(obj).find(Array.isArray) ?? obj.items ?? obj.checklist ?? obj.tasks ?? obj.data;
    if (Array.isArray(nested)) list = nested;
  } else {
    // Model ignored JSON mode and replied with plain lines
    list = text.split(/\r?\n/);
  }

  return list
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return String(obj.text ?? obj.title ?? obj.item ?? obj.task ?? '');
      }
      return String(item ?? '');
    })
    .map((t) => t.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/^["']|["']$/g, '').trim())
    .filter((t) => t.length > 0)
    .slice(0, 12);
}

function toastAiError(fallback: string, err: unknown) {
  console.error(fallback, err);
  const detail = err instanceof Error ? err.message : '';
  toast(detail && detail.length <= 60 ? detail : fallback, 'error');
}

export default function MissionsScreen() {
  const navigate = useNavigate();

  const [missions, setMissions] = useState<MissionItem[]>(() => {
    try {
      const raw = localStorage.getItem(MISSIONS_KEY);
      return raw ? (JSON.parse(raw) as MissionItem[]) : [];
    } catch {
      return [];
    }
  });

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [province, setProvince] = useState('');
  const [site, setSite] = useState('');
  const [dateRange, setDateRange] = useState('');

  const provinces = useMemo(() => {
    const set = new Set<string>();
    for (const c of nchadsContacts as Array<{ province?: string }>) {
      if (c.province) set.add(c.province);
    }
    return Array.from(set).sort();
  }, []);

  const sitesForProvince = useMemo(() => {
    if (!province) return [];
    const set = new Set<string>();
    for (const c of nchadsContacts as Array<{ province?: string; siteCode?: string }>) {
      if (c.province === province && c.siteCode) set.add(c.siteCode);
    }
    return Array.from(set).sort();
  }, [province]);
  const [budgetCode, setBudgetCode] = useState('');
  const [notes, setNotes] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [missionChannel, setMissionChannel] = useState<MissionChannel | null>(() => {
    try {
      const raw = localStorage.getItem(MISSION_CHANNEL_KEY);
      return raw ? (JSON.parse(raw) as MissionChannel) : null;
    } catch {
      return null;
    }
  });
  const [creatingChannel, setCreatingChannel] = useState(false);
  const dialogs = useDialogsStore((s) => s.dialogs);
  const telegramUsers = useMemo(
    () => dialogs.filter((d) => d.peerType === 'user'),
    [dialogs]
  );
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [teamSearch, setTeamSearch] = useState('');

  const [newTaskText, setNewTaskText] = useState('');
  const [newPersonText, setNewPersonText] = useState('');
  const [newTeamText, setNewTeamText] = useState('');
  const [newActivityText, setNewActivityText] = useState('');
  const [capaIssue, setCapaIssue] = useState('');
  const [capaOwner, setCapaOwner] = useState('');
  const [capaDue, setCapaDue] = useState('');
  const [activeSection, setActiveSection] = useState<'checklist' | 'people' | 'activities'>('checklist');
  const [aiLoading, setAiLoading] = useState(false);

  const handleAiChecklist = async () => {
    if (!activeMission) return;
    setAiLoading(true);
    try {
      const prompt = `Generate a concise 6-item practical field mission checklist in Cambodian Khmer (ភាសាខ្មែរ) for:
Mission: ${activeMission.title}
Location: ${activeMission.location}
Notes: ${activeMission.notes || 'none'}
Return ONLY a JSON array of strings, e.g. ["Item 1", "Item 2"].`;

      const data = await callGeminiGenerate({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
          thinkingConfig: { thinkingBudget: 0 },
        },
      });
      const items = parseChecklistResponse(extractGeminiText(data));
      if (items.length === 0) throw new Error('AI returned no checklist items');
      const newTasks: MissionTask[] = items.map((txt, i) => ({
        id: `t_${Date.now()}_${i}`,
        text: txt,
        done: false,
      }));
      setMissions((prev) =>
        prev.map((m) =>
          m.id === activeMission.id ? { ...m, tasks: [...m.tasks, ...newTasks] } : m
        )
      );
      toast(`Added ${newTasks.length} AI checklist items!`, 'success');
    } catch (err) {
      toastAiError('AI checklist generation failed', err);
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiReport = async () => {
    if (!activeMission) return;
    setAiLoading(true);
    try {
      const checklistSummary = activeMission.tasks
        .map((t) => `${t.done ? '[Done]' : '[Pending]'} ${t.text}`)
        .join('\n');
      const teamSummary = (activeMission.teamMembers || []).map((t) => (typeof t === 'string' ? t : t.name)).join(', ') || 'N/A';
      const peopleSummary = (activeMission.peopleMet || []).join(', ') || 'N/A';
      const activitiesSummary = (activeMission.activities || []).join('\n') || 'N/A';
      const prompt = `Write a concise, formal Cambodian Khmer (ភាសាខ្មែរ) mission report for Telegram based on:
Title: ${activeMission.title}
Goal: ${activeMission.notes || 'N/A'}
Meet Site: ${activeMission.location}
Date: ${activeMission.dateRange}
Budget Code: ${activeMission.budgetCode || 'N/A'}
Team (Who Came): ${teamSummary}
Meet Who: ${peopleSummary}
What to do / Checklist:
${checklistSummary || 'No items'}
Activities:
${activitiesSummary}
What Achieved: ${activeMission.achieved || 'N/A'}
Problem / Issue: ${activeMission.issues || 'N/A'}`;

      const data = await callGeminiGenerate({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4 },
      });
      const report = extractGeminiText(data);
      await mtprotoCall('messages.sendMessage', {
        peer: { _: 'inputPeerSelf' },
        message: report,
        random_id: Math.floor(Math.random() * 1e15),
      });
      toast('AI Khmer report sent to Saved Messages!', 'success');
    } catch (err) {
      toastAiError('AI report failed', err);
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    localStorage.setItem(MISSIONS_KEY, JSON.stringify(missions));
  }, [missions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return missions;
    return missions.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.location.toLowerCase().includes(q) ||
        (m.budgetCode || '').toLowerCase().includes(q)
    );
  }, [missions, search]);

  const activeMission = useMemo(
    () => missions.find((m) => m.id === selectedId) || null,
    [missions, selectedId]
  );

  const openPriorCapas = useMemo(() => {
    if (!activeMission) return [];
    const list: Array<{ missionTitle: string; item: CapaItem }> = [];
    for (const m of missions) {
      if (m.id === activeMission.id) continue;
      if (m.location === activeMission.location) {
        for (const c of m.capaItems || []) {
          if (c.status === 'Open') list.push({ missionTitle: m.title, item: c });
        }
      }
    }
    return list;
  }, [missions, activeMission]);

  const handleCheckIn = () => {
    if (!activeMission) return;
    const nowStr = new Date().toLocaleString();
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const val = `${nowStr} (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`;
          setMissions((prev) =>
            prev.map((m) => (m.id === activeMission.id ? { ...m, checkIn: val } : m))
          );
          toast('Checked in with GPS!', 'success');
        },
        () => {
          setMissions((prev) =>
            prev.map((m) => (m.id === activeMission.id ? { ...m, checkIn: nowStr } : m))
          );
          toast('Checked in!', 'success');
        },
        { timeout: 4000 }
      );
    } else {
      setMissions((prev) =>
        prev.map((m) => (m.id === activeMission.id ? { ...m, checkIn: nowStr } : m))
      );
      toast('Checked in!', 'success');
    }
  };

  const handleExportPdf = (m: MissionItem) => {
    const win = window.open('', '_blank');
    if (!win) {
      toast('Allow popups to export PDF', 'error');
      return;
    }
    const teamNames = (m.teamMembers || []).map((t) => (typeof t === 'string' ? t : t.name)).join(', ') || 'N/A';
    const peopleNames = (m.peopleMet || []).join(', ') || 'N/A';
    const tasksHtml = m.tasks
      .map((t) => `<tr><td>${t.done ? '✅ Done' : '⬜ Pending'}</td><td>${t.text}</td></tr>`)
      .join('');
    const capaHtml = (m.capaItems || [])
      .map((c) => `<tr><td>${c.issue}</td><td>${c.owner}</td><td>${c.dueDate}</td><td>${c.status}</td></tr>`)
      .join('');
    win.document.write(`<!doctype html><html><head><title>${m.title}</title><style>body{font-family:sans-serif;padding:24px;max-width:800px;margin:auto}h1{margin-bottom:4px}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #ddd;padding:8px;text-align:left;font-size:13px}th{background:#f5f5f5}</style></head><body><h1>${m.title}</h1><p><strong>Status:</strong> ${m.status || 'Planned'} | <strong>Site:</strong> ${m.location} | <strong>Date:</strong> ${m.dateRange}</p>${m.checkIn ? `<p><strong>Check-in:</strong> ${m.checkIn}</p>` : ''}${m.notes ? `<p><strong>Goal:</strong> ${m.notes}</p>` : ''}<p><strong>Team (Who Came):</strong> ${teamNames}</p><p><strong>Meet Who:</strong> ${peopleNames}</p><h3>Checklist</h3><table><tr><th>Status</th><th>Item</th></tr>${tasksHtml || '<tr><td colspan="2">None</td></tr>'}</table><h3>What Achieved</h3><p>${m.achieved || 'N/A'}</p><h3>Problem / Issue & CAPA</h3><p>${m.issues || ''}</p>${capaHtml ? `<table><tr><th>Issue</th><th>Owner</th><th>Due</th><th>Status</th></tr>${capaHtml}</table>` : ''}<script>window.print();</script></body></html>`);
    win.document.close();
  };

  const suggestedContacts = useMemo(() => {
    if (!activeMission) return [];
    const loc = activeMission.location.toLowerCase();
    return (nchadsContacts as Array<{ province?: string; siteCode?: string; name?: string; position?: string }>)
      .filter((c) => {
        if (!c.name) return false;
        const prov = (c.province || '').toLowerCase();
        return prov && loc.includes(prov);
      })
      .slice(0, 8);
  }, [activeMission]);

  const handleAiPolish = async () => {
    if (!activeMission) return;
    setAiLoading(true);
    try {
      const prompt = `Polish these rough mission notes into concise, formal Cambodian Khmer (ភាសាខ្មែរ) and return ONLY JSON:
{
  "achieved": "polished what achieved in Khmer",
  "issues": "polished problems/issues in Khmer"
}
Mission: ${activeMission.title} (${activeMission.location})
Activities: ${(activeMission.activities || []).join('; ') || 'none'}
Rough Achieved: ${activeMission.achieved || 'none'}
Rough Issues: ${activeMission.issues || 'none'}`;

      const data = await callGeminiGenerate({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
          thinkingConfig: { thinkingBudget: 0 },
        },
      });
      const parsed = parseJsonObject(extractGeminiText(data)) as { achieved?: string; issues?: string };
      setMissions((prev) =>
        prev.map((m) =>
          m.id === activeMission.id
            ? {
                ...m,
                achieved: parsed.achieved || m.achieved,
                issues: parsed.issues || m.issues,
              }
            : m
        )
      );
      toast('Polished Achieved & Issues in Khmer!', 'success');
    } catch (err) {
      toastAiError('AI Polish failed', err);
    } finally {
      setAiLoading(false);
    }
  };

  const handleCreateMission = () => {
    if (!title.trim()) {
      toast('Mission title is required', 'error');
      return;
    }
    if (!province) {
      toast('Please select a province', 'error');
      return;
    }
    if (sitesForProvince.length > 0 && !site) {
      toast('Please select a valid site for this province', 'error');
      return;
    }
    const item: MissionItem = {
      id: `m_${Date.now()}`,
      title: title.trim(),
      location: site ? `${province} · ${site}` : province,
      dateRange: dateRange.trim() || new Date().toLocaleDateString(),
      budgetCode: budgetCode.trim() || undefined,
      notes: notes.trim() || undefined,
      bannerUrl: bannerUrl || undefined,
      tasks: [],
      createdAt: Date.now(),
    };
    setMissions((prev) => [item, ...prev]);
    setCreateOpen(false);
    setSelectedId(item.id);
    setTitle('');
    setProvince('');
    setSite('');
    setDateRange('');
    setBudgetCode('');
    setNotes('');
    setBannerUrl('');
    toast('Mission created!', 'success');
  };

  const handleCreateMissionChannel = async () => {
    setCreatingChannel(true);
    try {
      const res = await mtprotoCall<{
        chats?: Array<{ id: number; access_hash?: string; title?: string }>;
      }>('channels.createChannel', {
        broadcast: true,
        title: 'Missions Storage',
        about: 'Telegram channel for storing Mission banners and reports',
      });
      const created = res?.chats?.[0];
      if (created?.id && created?.access_hash) {
        const ch: MissionChannel = {
          channelId: created.id,
          accessHash: created.access_hash,
          title: created.title || 'Missions Storage',
        };
        setMissionChannel(ch);
        localStorage.setItem(MISSION_CHANNEL_KEY, JSON.stringify(ch));
        toast(`Created channel "${ch.title}"!`, 'success');
      }
    } catch {
      toast('Failed to create mission channel', 'error');
    } finally {
      setCreatingChannel(false);
    }
  };

  const handleAddTask = () => {
    if (!activeMission || !newTaskText.trim()) return;
    const task: MissionTask = {
      id: `t_${Date.now()}`,
      text: newTaskText.trim(),
      done: false,
    };
    setMissions((prev) =>
      prev.map((m) => (m.id === activeMission.id ? { ...m, tasks: [...m.tasks, task] } : m))
    );
    setNewTaskText('');
  };

  const toggleTask = (taskId: string) => {
    if (!activeMission) return;
    setMissions((prev) =>
      prev.map((m) =>
        m.id === activeMission.id
          ? {
              ...m,
              tasks: m.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
            }
          : m
      )
    );
  };

  const deleteMission = (id: string) => {
    setMissions((prev) => prev.filter((m) => m.id !== id));
    if (selectedId === id) setSelectedId(null);
    toast('Mission deleted', 'info');
  };

  const sendReportToTelegram = async (m: MissionItem) => {
    try {
      const doneCount = m.tasks.filter((t) => t.done).length;
      const taskLines = m.tasks.map((t) => `${t.done ? '✅' : '⬜'} ${t.text}`).join('\n');
      const teamLine =
        m.teamMembers && m.teamMembers.length > 0
          ? `\n🚐 Team (Who Came):\n• ${m.teamMembers.map((t) => (typeof t === 'string' ? t : t.name)).join('\n• ')}`
          : '';
      const peopleLine =
        m.peopleMet && m.peopleMet.length > 0 ? `\n👥 Meet Who:\n• ${m.peopleMet.join('\n• ')}` : '';
      const actLine =
        m.activities && m.activities.length > 0 ? `\n📝 What to do / Activities:\n• ${m.activities.join('\n• ')}` : '';
      const text = [
        `📋 Title: ${m.title}`,
        m.notes ? `🎯 Goal: ${m.notes}` : '',
        `📍 Meet Site: ${m.location}`,
        `📅 Date: ${m.dateRange}`,
        m.budgetCode ? `💳 Code: ${m.budgetCode}` : '',
        teamLine,
        peopleLine,
        actLine,
        m.tasks.length > 0 ? `\nChecklist (${doneCount}/${m.tasks.length}):\n${taskLines}` : '',
        m.achieved ? `\n✅ What Achieved:\n${m.achieved}` : '',
        m.issues ? `\n⚠️ Problem / Issue:\n${m.issues}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      await mtprotoCall('messages.sendMessage', {
        peer: { _: 'inputPeerSelf' },
        message: text,
        random_id: Math.floor(Math.random() * 1e15),
      });
      toast('Mission report sent to Saved Messages!', 'success');
    } catch {
      toast('Failed to send report', 'error');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => {
              if (createOpen) setCreateOpen(false);
              else if (activeMission) setSelectedId(null);
              else navigate(-1);
            }}
            className={`w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform ${
              activeMission || createOpen ? '' : 'md:hidden'
            }`}
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        <h1 className="text-[17px] font-bold text-center truncate">
          {createOpen ? 'New Mission' : activeMission ? activeMission.title : 'Missions'}
        </h1>

        <div className="flex items-center justify-end">
          {!activeMission && !createOpen && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform"
              aria-label="New mission"
            >
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {createOpen ? (
        <div className="p-4 space-y-3 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
          <label className="block rounded-2xl border border-dashed border-tg-border/40 bg-tg-surface/60 overflow-hidden cursor-pointer">
            {bannerUrl ? (
              <img src={bannerUrl} alt="Mission banner" className="w-full h-36 object-cover" />
            ) : (
              <div className="h-24 flex items-center justify-center text-xs text-tg-text-hint">
                + Tap to add Mission Banner Image
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') setBannerUrl(reader.result);
                };
                reader.readAsDataURL(file);
              }}
            />
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Mission title (e.g. Onsite PDCA, Training, DQA)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={province}
              onChange={(e) => {
                setProvince(e.target.value);
                setSite('');
              }}
              className="px-3.5 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-xs text-tg-text focus:outline-none focus:border-tg-blue/50"
            >
              <option value="">Select Province...</option>
              {provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            {sitesForProvince.length > 0 ? (
              <select
                value={site}
                onChange={(e) => setSite(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-xs text-tg-text focus:outline-none focus:border-tg-blue/50"
              >
                <option value="">Select Site...</option>
                {sitesForProvince.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                placeholder="Date (e.g. Dec 7–11)"
                className="px-3.5 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
            )}
          </div>
          {sitesForProvince.length > 0 && (
            <input
              type="text"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              placeholder="Date (e.g. Dec 7–11)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
            />
          )}
          <input
            type="text"
            value={budgetCode}
            onChange={(e) => setBudgetCode(e.target.value)}
            placeholder="Budget / Mission code (optional)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes / Objective (optional)"
            rows={4}
            className="w-full px-3.5 py-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
          />
          <button
            type="button"
            onClick={handleCreateMission}
            className="w-full py-3 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
          >
            <Check className="w-4 h-4" />
            <span>Create Mission</span>
          </button>
        </div>
      ) : activeMission ? (
        <div className="p-4 space-y-4 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
          {activeMission.bannerUrl && (
            <img
              src={activeMission.bannerUrl}
              alt={activeMission.title}
              className="w-full h-40 object-cover rounded-2xl border border-tg-border/15"
            />
          )}
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-tg-text-secondary">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-tg-blue" />
                {activeMission.location}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-tg-blue" />
                {activeMission.dateRange}
              </span>
              {activeMission.budgetCode && (
                <span className="px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue text-[11px] font-medium">
                  {activeMission.budgetCode}
                </span>
              )}
            </div>
            {activeMission.notes && (
              <p className="text-xs text-tg-text-secondary whitespace-pre-wrap pt-1 border-t border-tg-border/10">
                {activeMission.notes}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-tg-border/10">
              <div className="flex items-center gap-1 flex-wrap">
                {(['Planned', 'In Progress', 'Submitted', 'Approved'] as MissionStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      setMissions((prev) =>
                        prev.map((m) =>
                          m.id === activeMission.id
                            ? { ...m, status: st, statusUpdatedAt: Date.now() }
                            : m
                        )
                      )
                    }
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${
                      (activeMission.status || 'Planned') === st
                        ? 'bg-tg-blue text-white'
                        : 'bg-tg-bg text-tg-text-secondary'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCheckIn}
                className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-semibold"
              >
                {activeMission.checkIn ? `✓ ${activeMission.checkIn.split('(')[0].trim()}` : 'Check-in'}
              </button>
            </div>
          </div>

          {openPriorCapas.length > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 text-[11px] text-amber-600 space-y-1">
              <p className="font-bold">Open CAPA from previous visits ({openPriorCapas.length}):</p>
              {openPriorCapas.map((x, idx) => (
                <p key={idx}>• {x.item.issue} ({x.item.owner} · Due {x.item.dueDate})</p>
              ))}
            </div>
          )}

          <div className="flex bg-tg-surface rounded-xl p-1 border border-tg-border/15">
            <button
              type="button"
              onClick={() => setActiveSection('checklist')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeSection === 'checklist' ? 'bg-tg-blue text-white' : 'text-tg-text-secondary'
              }`}
            >
              Checklist ({activeMission.tasks.filter((t) => t.done).length}/{activeMission.tasks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('people')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeSection === 'people' ? 'bg-tg-blue text-white' : 'text-tg-text-secondary'
              }`}
            >
              People ({(activeMission.peopleMet || []).length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('activities')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeSection === 'activities' ? 'bg-tg-blue text-white' : 'text-tg-text-secondary'
              }`}
            >
              Activities ({(activeMission.activities || []).length})
            </button>
          </div>

          {activeSection === 'checklist' && (
          <div className="space-y-2">
            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleAiChecklist()}
                className="px-2.5 py-1 rounded-xl bg-tg-blue/10 text-tg-blue text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
              >
                {aiLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>AI Checklist</span>
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddTask()}
                placeholder="Add checklist item..."
                className="flex-1 px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
              <button
                type="button"
                onClick={handleAddTask}
                className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold"
              >
                Add
              </button>
            </div>

            <div className="space-y-1.5">
              {activeMission.tasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleTask(t.id)}
                  className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-left"
                >
                  {t.done ? (
                    <CheckSquare className="w-4 h-4 text-tg-blue shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-tg-text-hint shrink-0" />
                  )}
                  <span className={`text-xs flex-1 ${t.done ? 'line-through text-tg-text-hint' : 'text-tg-text'}`}>
                    {t.text}
                  </span>
                </button>
              ))}
            </div>
          </div>
          )}

          {activeSection === 'people' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-tg-text-secondary">Team (Who Came)</p>
                <button
                  type="button"
                  onClick={() => {
                    setTeamSearch('');
                    setTeamModalOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-xl bg-tg-blue/10 text-tg-blue text-[11px] font-semibold"
                >
                  + From Telegram
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTeamText}
                  onChange={(e) => setNewTeamText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newTeamText.trim()) {
                      const val: PersonBadge = { name: newTeamText.trim(), avatarLetters: newTeamText.trim().slice(0, 2).toUpperCase(), avatarColor: '#3390EC' };
                      setMissions((prev) =>
                        prev.map((m) =>
                          m.id === activeMission.id
                            ? { ...m, teamMembers: [...(m.teamMembers || []), val] }
                            : m
                        )
                      );
                      setNewTeamText('');
                    }
                  }}
                  placeholder="Team member name..."
                  className="flex-1 px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newTeamText.trim()) return;
                    const val: PersonBadge = { name: newTeamText.trim(), avatarLetters: newTeamText.trim().slice(0, 2).toUpperCase(), avatarColor: '#3390EC' };
                    setMissions((prev) =>
                      prev.map((m) =>
                        m.id === activeMission.id
                          ? { ...m, teamMembers: [...(m.teamMembers || []), val] }
                          : m
                      )
                    );
                    setNewTeamText('');
                  }}
                  className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold"
                >
                  Add
                </button>
              </div>
              {(activeMission.teamMembers || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {(activeMission.teamMembers || []).map((member, i) => {
                    const mObj = typeof member === 'string' ? { name: member, avatarLetters: member.slice(0, 2).toUpperCase(), avatarColor: '#3390EC' } : member;
                    return (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-tg-blue/10 text-tg-blue text-xs"
                      >
                        <div className="shrink-0">
                          <Avatar
                            peerType="user"
                            peerId={mObj.peerId}
                            photoId={mObj.photoId}
                            hasPhoto={Boolean(mObj.photoId)}
                            letters={mObj.avatarLetters || mObj.name.slice(0, 2).toUpperCase()}
                            color={mObj.avatarColor || '#3390EC'}
                            size="xs"
                          />
                        </div>
                        <span>{mObj.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setMissions((prev) =>
                              prev.map((m) =>
                                m.id === activeMission.id
                                  ? { ...m, teamMembers: (m.teamMembers || []).filter((_, idx) => idx !== i) }
                                  : m
                              )
                            )
                          }
                          className="hover:text-rose-500"
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-tg-border/10">
              <p className="text-[11px] font-semibold text-tg-text-secondary">Meet Who (Site Staff)</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={newPersonText}
                onChange={(e) => setNewPersonText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newPersonText.trim()) {
                    const val = newPersonText.trim();
                    setMissions((prev) =>
                      prev.map((m) =>
                        m.id === activeMission.id
                          ? { ...m, peopleMet: [...(m.peopleMet || []), val] }
                          : m
                      )
                    );
                    setNewPersonText('');
                  }
                }}
                placeholder="Name / Position (e.g. Dr. Sokha - ART)"
                className="flex-1 px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newPersonText.trim()) return;
                  const val = newPersonText.trim();
                  setMissions((prev) =>
                    prev.map((m) =>
                      m.id === activeMission.id
                        ? { ...m, peopleMet: [...(m.peopleMet || []), val] }
                        : m
                    )
                  );
                  setNewPersonText('');
                }}
                className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold"
              >
                Add
              </button>
            </div>
            {(activeMission.peopleMet || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(activeMission.peopleMet || []).map((person, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-tg-surface border border-tg-border/15 text-xs"
                  >
                    <span>{person}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setMissions((prev) =>
                          prev.map((m) =>
                            m.id === activeMission.id
                              ? { ...m, peopleMet: (m.peopleMet || []).filter((_, idx) => idx !== i) }
                              : m
                          )
                        )
                      }
                      className="text-tg-text-hint hover:text-rose-500"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            {suggestedContacts.length > 0 && (
              <div className="space-y-1 pt-1">
                <p className="text-[11px] text-tg-text-hint">Quick-add from NCHADS Contacts:</p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedContacts.map((c, idx) => {
                    const label = c.position ? `${c.name} (${c.position})` : c.name!;
                    const alreadyAdded = (activeMission.peopleMet || []).includes(label);
                    if (alreadyAdded) return null;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setMissions((prev) =>
                            prev.map((m) =>
                              m.id === activeMission.id
                                ? { ...m, peopleMet: [...(m.peopleMet || []), label] }
                                : m
                            )
                          )
                        }
                        className="px-2.5 py-1 rounded-full bg-tg-blue/10 text-tg-blue text-[11px] font-medium hover:bg-tg-blue/20"
                      >
                        + {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-tg-border/10">
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleAiPolish()}
                  className="px-2.5 py-1 rounded-xl bg-tg-blue/10 text-tg-blue text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
                >
                  {aiLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>AI Polish</span>
                </button>
              </div>
              <textarea
                value={activeMission.achieved || ''}
                onChange={(e) =>
                  setMissions((prev) =>
                    prev.map((m) =>
                      m.id === activeMission.id ? { ...m, achieved: e.target.value } : m
                    )
                  )
                }
                placeholder="What achieved..."
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
              <textarea
                value={activeMission.issues || ''}
                onChange={(e) =>
                  setMissions((prev) =>
                    prev.map((m) =>
                      m.id === activeMission.id ? { ...m, issues: e.target.value } : m
                    )
                  )
                }
                placeholder="Problem / Issue..."
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
            </div>
          </div>
          </div>
          )}

          {activeSection === 'activities' && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={newActivityText}
                onChange={(e) => setNewActivityText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newActivityText.trim()) {
                    const val = newActivityText.trim();
                    setMissions((prev) =>
                      prev.map((m) =>
                        m.id === activeMission.id
                          ? { ...m, activities: [...(m.activities || []), val] }
                          : m
                      )
                    );
                    setNewActivityText('');
                  }
                }}
                placeholder="Log activity / finding..."
                className="flex-1 px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newActivityText.trim()) return;
                  const val = newActivityText.trim();
                  setMissions((prev) =>
                    prev.map((m) =>
                      m.id === activeMission.id
                        ? { ...m, activities: [...(m.activities || []), val] }
                        : m
                    )
                  );
                  setNewActivityText('');
                }}
                className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold"
              >
                Add
              </button>
            </div>
            {(activeMission.activities || []).length > 0 && (
              <div className="space-y-1.5">
                {(activeMission.activities || []).map((act, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
                  >
                    <span>{act}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setMissions((prev) =>
                          prev.map((m) =>
                            m.id === activeMission.id
                              ? { ...m, activities: (m.activities || []).filter((_, idx) => idx !== i) }
                              : m
                          )
                        )
                      }
                      className="text-tg-text-hint hover:text-rose-500 shrink-0"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-tg-border/10">
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleAiPolish()}
                  className="px-2.5 py-1 rounded-xl bg-tg-blue/10 text-tg-blue text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
                >
                  {aiLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>AI Polish</span>
                </button>
              </div>
              <textarea
                value={activeMission.achieved || ''}
                onChange={(e) =>
                  setMissions((prev) =>
                    prev.map((m) =>
                      m.id === activeMission.id ? { ...m, achieved: e.target.value } : m
                    )
                  )
                }
                placeholder="What achieved..."
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
              <textarea
                value={activeMission.issues || ''}
                onChange={(e) =>
                  setMissions((prev) =>
                    prev.map((m) =>
                      m.id === activeMission.id ? { ...m, issues: e.target.value } : m
                    )
                  )
                }
                placeholder="Problem / Issue..."
                rows={2}
                className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
            </div>
          </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleAiReport()}
              className="flex-1 py-2.5 rounded-xl bg-tg-surface border border-tg-blue/30 text-tg-blue text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {aiLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>AI Report</span>
            </button>
            <button
              type="button"
              onClick={() => void sendReportToTelegram(activeMission)}
              className="flex-1 py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf(activeMission)}
              className="px-3 py-2.5 rounded-xl bg-tg-surface border border-tg-border/20 text-xs font-bold"
            >
              PDF
            </button>
            <button
              type="button"
              onClick={() => deleteMission(activeMission.id)}
              className="px-4 py-2.5 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold flex items-center justify-center"
              aria-label="Delete mission"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 space-y-3 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search missions..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue/50"
              />
            </div>
            {!missionChannel ? (
              <button
                type="button"
                disabled={creatingChannel}
                onClick={() => void handleCreateMissionChannel()}
                className="px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/20 text-xs font-semibold text-tg-text hover:border-tg-blue/40 whitespace-nowrap disabled:opacity-50"
              >
                {creatingChannel ? 'Creating...' : '+ Channel'}
              </button>
            ) : (
              <span className="px-2.5 py-1.5 rounded-xl bg-tg-blue/10 text-tg-blue text-[11px] font-semibold whitespace-nowrap">
                ✓ {missionChannel.title}
              </span>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <p className="text-sm font-semibold text-tg-text">No missions yet</p>
              <p className="text-xs text-tg-text-secondary">
                Tap <strong>+</strong> to create your first mission.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map((m) => {
                const done = m.tasks.filter((t) => t.done).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 text-left space-y-2 hover:border-tg-blue/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-bold text-tg-text line-clamp-2">{m.title}</h3>
                      {m.budgetCode && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue shrink-0">
                          {m.budgetCode}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-tg-text-secondary">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-tg-blue shrink-0" />
                        {m.location}
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <Calendar className="w-3 h-3 text-tg-blue shrink-0" />
                        {m.dateRange}
                      </span>
                    </div>
                    {m.tasks.length > 0 && (
                      <div className="text-[10px] text-tg-text-hint">
                        Checklist: {done}/{m.tasks.length} done
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {teamModalOpen && activeMission && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-3 ">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Select Team from Telegram</h2>
              <button type="button" onClick={() => setTeamModalOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={teamSearch}
                onChange={(e) => setTeamSearch(e.target.value)}
                placeholder="Search Telegram contacts..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {telegramUsers
                .filter((u) => u.title.toLowerCase().includes(teamSearch.trim().toLowerCase()))
                .map((u) => {
                  const added = (activeMission.teamMembers || []).some(
                    (t) => (typeof t === 'string' ? t : t.name) === u.title
                  );
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        if (added) return;
                        const badge: PersonBadge = {
                          name: u.title,
                          avatarLetters: u.avatarLetters,
                          avatarColor: u.avatarColor,
                          peerId: u.peerId,
                          photoId: u.photoId,
                        };
                        setMissions((prev) =>
                          prev.map((m) =>
                            m.id === activeMission.id
                              ? { ...m, teamMembers: [...(m.teamMembers || []), badge] }
                              : m
                          )
                        );
                        toast(`Added ${u.title}`, 'success');
                      }}
                      className="w-full flex items-center justify-between gap-2 p-2 rounded-xl bg-tg-surface border border-tg-border/15 text-left hover:border-tg-blue/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="shrink-0">
                          <Avatar
                            chatId={u.id}
                            peerType="user"
                            peerId={u.peerId}
                            accessHash={u.accessHash}
                            hasPhoto={u.hasPhoto}
                            photoId={u.photoId}
                            letters={u.avatarLetters}
                            color={u.avatarColor}
                            size="sm"
                          />
                        </div>
                        <span className="text-xs font-medium truncate">{u.title}</span>
                      </div>
                      {added && <Check className="w-4 h-4 text-tg-blue shrink-0" />}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
