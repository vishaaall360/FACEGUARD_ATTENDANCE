import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { format } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Users, Clock, CheckCircle, AlertCircle } from 'lucide-react';

export const AttendanceDashboard: React.FC = () => {
  const [records, setRecords] = useState<any[]>([]);
  const [stats, setStats] = useState({ total: 0, present: 0, late: 0 });

  useEffect(() => {
    const q = query(collection(db, 'attendance'), orderBy('timestamp', 'desc'), limit(50));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRecords(data);
      
      // Calculate simple stats for today
      const today = new Date().toISOString().split('T')[0];
      const todayRecords = data.filter((r: any) => r.timestamp.startsWith(today));
      setStats({
        total: todayRecords.length,
        present: todayRecords.filter((r: any) => r.status === 'present').length,
        late: todayRecords.filter((r: any) => r.status === 'late').length
      });
    });

    return () => unsubscribe();
  }, []);

  const chartData = [
    { name: 'Present', value: stats.present, color: '#10b981' },
    { name: 'Late', value: stats.late, color: '#f59e0b' },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard 
          icon={<Users className="w-6 h-6 text-blue-400" />} 
          label="Total Today" 
          value={stats.total} 
          color="bg-blue-500/10"
        />
        <StatCard 
          icon={<CheckCircle className="w-6 h-6 text-emerald-400" />} 
          label="Present" 
          value={stats.present} 
          color="bg-emerald-500/10"
        />
        <StatCard 
          icon={<Clock className="w-6 h-6 text-amber-400" />} 
          label="Late" 
          value={stats.late} 
          color="bg-amber-500/10"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-6">
          <h3 className="text-lg font-semibold mb-6 flex items-center space-x-2">
            <span>Attendance Overview</span>
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#333" vertical={false} />
                <XAxis dataKey="name" stroke="#666" fontSize={12} />
                <YAxis stroke="#666" fontSize={12} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#18181b', border: '1px solid #333', borderRadius: '8px' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-6">
          <h3 className="text-lg font-semibold mb-6">Recent Activity</h3>
          <div className="space-y-4 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
            {records.map((record) => (
              <div key={record.id} className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-zinc-700 to-zinc-800 flex items-center justify-center text-sm font-bold">
                    {record.userName.charAt(0)}
                  </div>
                  <div>
                    <p className="font-medium text-sm">{record.userName}</p>
                    <p className="text-xs text-zinc-500">{format(new Date(record.timestamp), 'MMM d, h:mm a')}</p>
                  </div>
                </div>
                <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${
                  record.status === 'present' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                }`}>
                  {record.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ icon, label, value, color }: any) => (
  <div className={`p-6 rounded-2xl border border-white/5 ${color} flex items-center space-x-4`}>
    <div className="p-3 bg-zinc-900 rounded-xl shadow-inner">
      {icon}
    </div>
    <div>
      <p className="text-sm text-zinc-400 font-medium">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  </div>
);
