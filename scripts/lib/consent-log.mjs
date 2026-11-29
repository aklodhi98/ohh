// Checks on a v0.3 consent log that compare fields with each other, which JSON
// Schema can't do. Returns a list of { rule, message }; an empty list means the
// log passes. Run it only on a log that already passes the schema.

const hostOf = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
};

export function checkConsentLog(log) {
  const problems = [];
  const report = (rule, receipt, message) => problems.push({ rule, message: `${receipt.receipt_id}: ${message}` });
  const receipts = log.receipts ?? [];

  receipts.forEach((receipt, index) => {
    if (receipt.requester_client_id !== undefined && receipt.requester_domain !== undefined) {
      const host = hostOf(receipt.requester_client_id);
      if (host !== receipt.requester_domain) {
        report(
          'requester-domain',
          receipt,
          `requester_domain "${receipt.requester_domain}" is not the host of requester_client_id ${receipt.requester_client_id}`,
        );
      }
    }

    if (receipt.outcome !== 'revoked') return;
    const grant = receipts
      .slice(0, index)
      .find(
        (earlier) =>
          earlier.outcome === 'granted' &&
          earlier.grant_id === receipt.grant_id &&
          earlier.requester_client_id === receipt.requester_client_id,
      );
    if (!grant) {
      report(
        'revoked-without-grant',
        receipt,
        `revokes ${receipt.grant_id}, but no earlier granted receipt from ${receipt.requester_client_id} has that grant_id`,
      );
    } else if (!(Date.parse(receipt.decided_at) > Date.parse(grant.decided_at))) {
      report(
        'revoked-before-grant',
        receipt,
        `decided_at ${receipt.decided_at} is not after the grant it revokes (${grant.receipt_id}, ${grant.decided_at})`,
      );
    }
  });
  return problems;
}
