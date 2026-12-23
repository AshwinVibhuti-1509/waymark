import { useState } from 'react';
import { LIMITS, type ParseResult, type ProjectDocument } from '../contracts';
import { parseProject } from '../core';

/** Baseline tool: runs the real document parser on a chosen file. WM-01U may replace it. */
export function FileCheck() {
  const [result, setResult] = useState<ParseResult<ProjectDocument> | null>(null);

  async function check(file: File | undefined) {
    if (!file) return;
    if (file.size > LIMITS.documentBytes) {
      const message = 'The file is larger than 2 MB.';
      setResult({ ok: false, issues: [{ code: 'too-large', severity: 'error', path: [], message }] });
      return;
    }
    setResult(parseProject(await file.text()));
  }

  return (
    <section>
      <h2>Check a project file</h2>
      <input
        type="file"
        accept="application/json,.json"
        aria-label="Project file"
        onChange={(event) => void check(event.target.files?.[0])}
      />
      <div role="status">{result && <Outcome result={result} />}</div>
    </section>
  );
}

function Outcome({ result }: { readonly result: ParseResult<ProjectDocument> }) {
  const errors = result.issues.filter((issue) => issue.severity === 'error').length;
  return (
    <>
      <p>
        {!result.ok
          ? 'This file cannot be opened.'
          : errors > 0
            ? `${result.document.event.name}: ${errors} to fix before compiling.`
            : `${result.document.event.name}: valid. ${result.document.event.venue.nodes.length} nodes, ${result.document.event.venue.edges.length} connections.`}
      </p>
      <ul>
        {result.issues.map((issue, i) => (
          <li key={i}>
            {issue.severity} at {issue.path.join('.') || 'file'}: {issue.message}
          </li>
        ))}
      </ul>
    </>
  );
}
