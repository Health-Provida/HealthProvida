import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Search,
  MessageCircle,
  Inbox,
  Archive,
  CheckCheck,
  Send,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
  admin_reply?: string;
}

async function fetchContactMessages(): Promise<ContactMessage[]> {
  if (!supabase) throw new Error("Database unavailable");
  const { data, error } = await supabase
    .from("contact_messages")
    .select("*,name:sender_name,email:sender_email")
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

async function updateContactMessage(
  id: string,
  patch: { status?: string; admin_reply?: string },
) {
  if (!supabase) throw new Error("Database unavailable");
  const { data, error } = await supabase
    .from("contact_messages")
    .update({ ...patch, is_read:true, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export default function ContactMessages() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedMsg, setSelectedMsg] = useState<ContactMessage | null>(null);
  const [reply, setReply] = useState("");

  const queryClient = useQueryClient();

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["contact-messages"],
    queryFn: fetchContactMessages,
  });

  const mutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: { status?: string; admin_reply?: string };
    }) => updateContactMessage(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contact-messages"] });
      toast.success("Message updated");
      setSelectedMsg(null);
      setReply("");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered = messages.filter((m) => {
    const matchSearch =
      !search ||
      m.name?.toLowerCase().includes(search.toLowerCase()) ||
      m.email?.toLowerCase().includes(search.toLowerCase()) ||
      m.subject?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || m.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const unreadCount = messages.filter((m) => m.status === "new" || m.status === "unread").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contact Messages"
        description="Incoming support and contact form submissions"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Messages" value={messages.length} icon={MessageCircle} />
        <StatCard label="Unread" value={unreadCount} icon={Inbox} />
        <StatCard
          label="Archived"
          value={messages.filter((m) => m.status === "archived").length}
          icon={Archive}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, email or subject…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="new">New</SelectItem>
            <SelectItem value="read">Read</SelectItem>
            <SelectItem value="replied">Replied</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  No messages found
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((msg) => (
                <TableRow
                  key={msg.id}
                  className={msg.status === "new" ? "font-medium" : ""}
                >
                  <TableCell>{msg.name}</TableCell>
                  <TableCell className="text-muted-foreground">{msg.email}</TableCell>
                  <TableCell className="max-w-[200px] truncate">{msg.subject}</TableCell>
                  <TableCell>
                    <StatusBadge status={msg.status} />
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(msg.created_at).toLocaleDateString("en-NG", {
                      day: "numeric",
                      month: "short",
                    })}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedMsg(msg);
                        setReply(msg.admin_reply ?? "");
                        // mark as read
                        if (msg.status === "new" || msg.status === "unread") {
                          mutation.mutate({ id: msg.id, patch: { status: "read" } });
                        }
                      }}
                    >
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!selectedMsg} onOpenChange={() => setSelectedMsg(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedMsg?.subject}</DialogTitle>
            <DialogDescription>
              From {selectedMsg?.name} ({selectedMsg?.email})
              {selectedMsg?.phone && ` • ${selectedMsg.phone}`}
            </DialogDescription>
          </DialogHeader>
          {selectedMsg && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg bg-muted/50 p-3 text-sm whitespace-pre-wrap">
                {selectedMsg.message}
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Reply</label>
                <Textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Type your response…"
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (selectedMsg) {
                  mutation.mutate({
                    id: selectedMsg.id,
                    patch: { status: "archived" },
                  });
                }
              }}
              disabled={mutation.isPending}
            >
              <Archive className="mr-1.5 h-3.5 w-3.5" />
              Archive
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (selectedMsg) {
                  mutation.mutate({
                    id: selectedMsg.id,
                    patch: { status: "read" },
                  });
                }
              }}
              disabled={mutation.isPending}
            >
              <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
              Mark read
            </Button>
            {selectedMsg && <Button asChild variant="outline" disabled={!reply.trim()}>
              <a href={`mailto:${encodeURIComponent(selectedMsg.email)}?subject=${encodeURIComponent("Re: " + selectedMsg.subject)}&body=${encodeURIComponent(reply)}`}>Open email draft</a>
            </Button>}
            <Button
              size="sm"
              onClick={() => {
                if (selectedMsg) {
                  mutation.mutate({
                    id: selectedMsg.id,
                    patch: { status: "replied", admin_reply: reply },
                  });
                }
              }}
              disabled={mutation.isPending || !reply.trim()}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              Record reply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
