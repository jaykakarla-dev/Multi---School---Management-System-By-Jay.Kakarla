import { IconAction } from '../../components/ui/IconAction';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import React, { useCallback, useEffect, useState } from 'react';
import { Bell, MessageSquareHeart, Plus, Send } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { DetailDrawer } from '../../components/ui/DetailDrawer';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

interface NoticeRow {
  id: number;
  title: string;
  body: string;
  audience: string;
  channel: string;
  priority: string;
  created_at: string;
}

interface CommLogRow {
  id: number;
  channel: string;
  recipient: string;
  subject: string;
  status: string;
  created_at: string;
}

interface ContactUser {
  id: number;
  full_name: string;
  email: string;
  user_type: string;
  designation: string | null;
}

interface ChatMessage {
  id: number;
  sender_user_id: number;
  recipient_user_id: number;
  sender_name: string;
  recipient_name: string;
  message_text: string;
  created_at: string;
}

export function CommunicationHubPage() {
  const { user, can } = useAuth();
  const [tab, setTab] = useState<'notices' | 'chat' | 'logs'>('notices');
  const [notices, setNotices] = useState<NoticeRow[]>([]);
  const [logs, setLogs] = useState<CommLogRow[]>([]);
  const [contacts, setContacts] = useState<ContactUser[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<number>(0);
  const [chatText, setChatText] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [noticeForm, setNoticeForm] = useState({
    title: '',
    body: '',
    audience: 'parents' as 'all' | 'parents' | 'staff' | 'students' | 'drivers',
    channel: 'all_channels' as 'in_app' | 'email' | 'sms' | 'push' | 'all_channels',
    priority: 'normal' as 'normal' | 'important' | 'urgent',
    sendEmailsNow: true,
  });

  const loadData = useCallback(async () => {
    const [nRes, cRes] = await Promise.all([
      apiRequest<{ notices: NoticeRow[]; logs: CommLogRow[] }>('/api/v1/communication/notices'),
      apiRequest<{ contacts: ContactUser[]; messages: ChatMessage[] }>('/api/v1/communication/chat'),
    ]);
    setNotices(nRes.notices);
    setLogs(nRes.logs);
    setContacts(cRes.contacts);
    setMessages(cRes.messages);
    if (cRes.contacts[0]) {
      setSelectedContactId((prev) => prev || cRes.contacts[0]!.id);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/v1/communication/notices', {
      method: 'POST',
      body: JSON.stringify(noticeForm),
    });
    setDrawerOpen(false);
    setNoticeForm({ ...noticeForm, title: '', body: '' });
    await loadData();
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContactId || !chatText.trim()) return;
    await apiRequest('/api/v1/communication/chat', {
      method: 'POST',
      body: JSON.stringify({ recipientUserId: selectedContactId, messageText: chatText.trim() }),
    });
    setChatText('');
    await loadData();
  };

  const activeThreadMessages = messages.filter(
    (m) =>
      (m.sender_user_id === user?.userId && m.recipient_user_id === selectedContactId) ||
      (m.recipient_user_id === user?.userId && m.sender_user_id === selectedContactId)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Parent Communication Hub</h1>
          <p className="text-sm text-slate-500">SMS, Email SMTP, Push notifications, School Circulars & Direct In-App Parent-Teacher Chat.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => setTab('notices')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'notices' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>Notices ({notices.length})</button>
            <button type="button" onClick={() => setTab('chat')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'chat' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>In-App Chat</button>
            <button type="button" onClick={() => setTab('logs')} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === 'logs' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>SMS / Email Logs ({logs.length})</button>
          </div>
          {can('communication', 'create') && (
            <IconAction icon={Plus} label="Broadcast Notice" tone="primary" onClick={() => setDrawerOpen(true)}/>
          )}
        </div>
      </div>

      {tab === 'notices' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {notices.map((n) => (
            <div key={n.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Bell className="h-4 w-4 text-orange-500" /> {n.title}
                </span>
                <Badge tone={n.priority === 'urgent' ? 'rose' : 'indigo'}>{n.audience}</Badge>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{n.body}</p>
              <div className="pt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>Channels: {n.channel}</span>
                <span>{new Date(n.created_at).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 rounded-2xl border border-slate-200 bg-white overflow-hidden min-h-[460px]">
          <div className="border-e border-slate-200 p-3 space-y-1.5 bg-slate-50">
            <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">Contacts</div>
            {contacts.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedContactId(c.id)}
                className={`w-full rounded-xl p-3 text-start transition ${selectedContactId === c.id ? 'bg-indigo-600 text-white' : 'hover:bg-white text-slate-800'}`}
              >
                <div className="text-xs font-bold">{c.full_name}</div>
                <div className={`text-[10px] ${selectedContactId === c.id ? 'text-indigo-100' : 'text-slate-500'}`}>{c.user_type} • {c.designation ?? c.email}</div>
              </button>
            ))}
          </div>
          <div className="lg:col-span-2 flex flex-col justify-between p-4">
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {activeThreadMessages.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">
                  <MessageSquareHeart className="mx-auto h-8 w-8 mb-2 text-slate-300" />
                  Start a direct parent-teacher conversation below.
                </div>
              ) : (
                activeThreadMessages.map((m) => {
                  const mine = m.sender_user_id === user?.userId;
                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div className={`max-w-md rounded-2xl px-4 py-2.5 text-xs ${mine ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-900'}`}>
                        <div className="font-bold opacity-80 mb-0.5">{m.sender_name}</div>
                        <div>{m.message_text}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <form onSubmit={handleSendChat} className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
              <input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700">
                <Send className="h-3.5 w-3.5" /> Send
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <DataTable
          title="Multi-Channel Delivery Ledger"
          rows={logs}
          rowKey={(r) => r.id}
          columns={[
            { key: 'ch', header: 'Channel', exportValue: (r) => r.channel, render: (r) => <Badge tone="indigo">{r.channel}</Badge> },
            { key: 'rec', header: 'Recipient', exportValue: (r) => r.recipient, render: (r) => <span className="text-xs font-semibold">{r.recipient}</span> },
            { key: 'sub', header: 'Subject', exportValue: (r) => r.subject, render: (r) => <span className="text-xs">{r.subject}</span> },
            { key: 'st', header: 'Status', exportValue: (r) => r.status, render: (r) => <Badge tone="emerald">{r.status}</Badge> },
          ]}
        />
      )}

      <DetailDrawer open={drawerOpen} title="Broadcast Multi-Channel Notice" onClose={() => setDrawerOpen(false)}>
        <form onSubmit={handleCreateNotice} className="space-y-4">
          <input required value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} placeholder="Notice Title" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <SearchableSelect value={noticeForm.audience} onChange={(e) => setNoticeForm({ ...noticeForm, audience: e.target.value as 'all' | 'parents' | 'staff' | 'students' | 'drivers' })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="all">All Users</option>
              <option value="parents">Parents Only</option>
              <option value="staff">Staff & Teachers</option>
              <option value="drivers">Fleet Drivers</option>
            </SearchableSelect>
            <SearchableSelect value={noticeForm.channel} onChange={(e) => setNoticeForm({ ...noticeForm, channel: e.target.value as 'in_app' | 'email' | 'sms' | 'push' | 'all_channels' })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="all_channels">All (Email SMTP + SMS + Push + In-App)</option>
              <option value="email">Email SMTP</option>
              <option value="sms">SMS</option>
              <option value="push">Push Alert</option>
            </SearchableSelect>
          </div>
          <textarea rows={4} required value={noticeForm.body} onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })} placeholder="Notice message body..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white">Publish & Dispatch</button>
        </form>
      </DetailDrawer>
    </div>
  );
}
