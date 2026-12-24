import { useState } from 'react';
import { LIMITS, type ParseResult, type ProjectDocument } from '../contracts';
import { parseProject } from '../core';

/** Checks any uploaded waymark.project JSON through the canonical parser. */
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
    <section className="index-checker" aria-labelledby="file-check-heading">
      <h2 id="file-check-heading">Check a project file</h2>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <input
          type="file"
          className="index-file-input"
          accept="application/json,.json"
          aria-label="Project file"
          onChange={(event) => void check(event.target.files?.[0])}
        />
        <a href="#/go/kinetica-2027/at/cp-registration" className="btn btn-compact">
          Open KINETICA 2027 QR Link →
        </a>
      </div>
      <div role="status" style={{ fontSize: 13 }}>
        {result && <Outcome result={result} />}
      </div>
    </section>
  );
}

function Outcome({ result }: { readonly result: ParseResult<ProjectDocument> }) {
  const errors = result.issues.filter((issue) => issue.severity === 'error').length;
  return (
    <>
      <p style={{ margin: '6px 0', fontWeight: 600 }}>
        {!result.ok
          ? 'This file cannot be opened.'
          : errors > 0
            ? `${result.document.event.name}: ${errors} to fix before compiling.`
            : `${result.document.event.name}: valid. ${result.document.event.venue.nodes.length} nodes, ${result.document.event.venue.edges.length} connections.`}
      </p>
      {result.issues.length > 0 && (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {result.issues.map((issue, i) => (
            <li key={i}>
              {issue.severity} at {issue.path.join('.') || 'file'}: {issue.message}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
