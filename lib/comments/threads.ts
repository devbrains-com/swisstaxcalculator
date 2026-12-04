export interface CommentAnchor {
  selector: string;
  label: string;
  /** Click fractions within the selected element. */
  x: number;
  y: number;
  /** Older comments only have the readable label and element-relative fractions. */
  fingerprint?: string;
  pagePosition?: { x: number; y: number };
  viewport: { width: number; height: number };
}

export interface PageComment {
  id: number;
  created_at: string;
  page_path: string;
  parent_id: number | null;
  author: 'owner' | 'agent';
  body: string;
  status: 'open' | 'resolved';
  anchor: CommentAnchor | null;
}

export const stages = {
  question: 'Frage an dich',
  review: 'Zu prüfen',
  claude: 'Bei Claude',
  done: 'Erledigt'
} as const;
export type Stage = keyof typeof stages;

export function buildThreads(comments: PageComment[]) {
  const byParent = new Map<number, PageComment[]>();
  for (const row of comments) {
    if (row.parent_id === null) continue;
    const siblings = byParent.get(row.parent_id) ?? [];
    siblings.push(row);
    byParent.set(row.parent_id, siblings);
  }
  return comments
    .filter((row) => row.parent_id === null)
    .map((root) => {
      const replies = byParent.get(root.id) ?? [];
      const last = replies.at(-1);
      let stage: Stage = 'claude';
      if (root.status === 'resolved') stage = 'done';
      else if (last?.author === 'agent')
        stage = last.body.trimStart().startsWith('Frage:') ? 'question' : 'review';
      return { root, replies, stage };
    });
}
