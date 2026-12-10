import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Check, X, Tag } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface PendingTag {
  id: string;
  memory_id: string;
  tagged_by_name: string;
  invitation_message: string;
}

interface TagNotificationsProps {
  userId: string;
  onTagChanged?: () => void | Promise<void>;
}

export function TagNotifications({ userId, onTagChanged }: TagNotificationsProps) {
  const [pendingTags, setPendingTags] = useState<PendingTag[]>([]);
  const [open, setOpen] = useState(false);

  const loadPendingTags = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_pending_tag_notifications');

    if (error) {
      console.error('Error loading pending tag notifications:', error);
      return;
    }

    if (!data || data.length === 0) {
      setPendingTags([]);
      return;
    }

    setPendingTags(
      data.map((t) => ({
        id: t.id,
        memory_id: t.memory_id,
        tagged_by_name: t.tagged_by_name || 'Someone',
        invitation_message: t.invitation_message || 'Invited you to a shared memory',
      }))
    );
  }, []);

  useEffect(() => { loadPendingTags(); }, [loadPendingTags]);

  // Poll every 30s for new tags
  useEffect(() => {
    const interval = setInterval(loadPendingTags, 30000);
    return () => clearInterval(interval);
  }, [loadPendingTags]);

  const handleApprove = async (tagId: string) => {
    const { error } = await supabase
      .from('memory_tags')
      .update({ status: 'approved' })
      .eq('id', tagId)
      .eq('user_id', userId);
    if (error) {
      toast.error(`Could not approve memory invitation: ${error.message}`);
      return;
    }
    setPendingTags(prev => prev.filter(t => t.id !== tagId));
    await onTagChanged?.();
  };

  const handleReject = async (tagId: string) => {
    const { error } = await supabase
      .from('memory_tags')
      .update({ status: 'rejected' })
      .eq('id', tagId)
      .eq('user_id', userId);
    if (error) {
      toast.error(`Could not reject memory invitation: ${error.message}`);
      return;
    }
    setPendingTags(prev => prev.filter(t => t.id !== tagId));
    await onTagChanged?.();
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground relative"
        aria-label={pendingTags.length > 0 ? `Shared memory invitations, ${pendingTags.length} pending` : 'Shared memory invitations'}
        aria-expanded={open}
        title="Tag notifications"
      >
        <Bell className="w-4 h-4" />
        {pendingTags.length > 0 && (
          <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-accent text-[10px] text-accent-foreground rounded-full flex items-center justify-center animate-pulse">
            {pendingTags.length}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-xl shadow-2xl z-50 overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <Tag className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium text-foreground">Memory Tags</span>
            </div>

            <div className="max-h-64 overflow-y-auto">
              {pendingTags.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">No pending tags</p>
              ) : (
                pendingTags.map(tag => (
                  <div key={tag.id} className="px-4 py-3 border-b border-border/50 last:border-0">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg overflow-hidden border border-primary/20 bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <Tag className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-muted-foreground">
                          <span className="text-foreground font-medium">{tag.tagged_by_name}</span> tagged you
                        </p>
                        <p className="text-xs text-foreground/80 truncate mt-0.5">{tag.invitation_message}</p>
                        <div className="flex gap-1 mt-2">
                          <button
                            onClick={() => handleApprove(tag.id)}
                            className="flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-primary/20 text-primary hover:bg-primary/30 transition-colors"
                          >
                            <Check className="w-3 h-3" /> Approve
                          </button>
                          <button
                            onClick={() => handleReject(tag.id)}
                            className="flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-destructive/20 text-destructive hover:bg-destructive/30 transition-colors"
                          >
                            <X className="w-3 h-3" /> Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
