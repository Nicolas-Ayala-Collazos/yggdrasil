//! Count plans and find three winners for every subset of available conditions.
//! No network, filesystem access or unsafe code. The Python driver owns Parquet I/O.
#![forbid(unsafe_code)]

use std::io::{self, BufWriter, Read, Write};

const MAX_GATES: usize = 24;
const MAX_PLANS: usize = 200_000;
const RECORD: usize = 32;
const HEADER: usize = 12;

#[derive(Clone, Copy, Default, Debug, PartialEq)]
struct Row {
    count: u32,
    best: [u32; 3],
}

#[derive(Clone, Copy, Default)]
struct Plan {
    id: u32,
    scores: [i64; 3],
}

impl Plan {
    fn rank(&self, profile: usize) -> (i64, i64, u32) {
        (self.scores[profile], self.scores[0], self.id)
    }
}

impl Row {
    fn merge(&mut self, other: Self, plans: &[Plan]) {
        if other.count == 0 {
            return;
        }
        if self.count == 0 {
            *self = other;
            return;
        }
        self.count += other.count;
        for k in 0..3 {
            let x = other.best[k] as usize;
            let y = self.best[k] as usize;
            if plans[x].rank(k) < plans[y].rank(k) {
                self.best[k] = x as u32;
            }
        }
    }
}

// Subset zeta transform. Each split joins disjoint families of plans.
// After bit k, a set may omit any of the first k+1 requirements.
fn reduce(rows: &mut [Row], plans: &[Plan]) {
    let mut step = 1;
    while step < rows.len() {
        for chunk in rows.chunks_exact_mut(2 * step) {
            let (left, right) = chunk.split_at_mut(step);
            for (a, b) in left.iter().zip(right) {
                b.merge(*a, plans);
            }
        }
        step *= 2;
    }
}

fn invalid() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, "Invalid YGG1 input")
}

fn number(data: &[u8]) -> u32 {
    u32::from_le_bytes(data[..4].try_into().unwrap())
}

fn run(mut input: impl Read, mut out: impl Write) -> io::Result<()> {
    let mut header = [0; HEADER];
    input.read_exact(&mut header)?;
    let n = number(&header[4..]) as usize;
    let count = number(&header[8..]) as usize;
    if &header[..4] != b"YGG1" || n > MAX_GATES || count > MAX_PLANS {
        return Err(invalid());
    }
    let mut plans = Vec::with_capacity(count);
    let mut requirements = Vec::with_capacity(count);
    let mut record = [0; RECORD];
    let mut last_id = 0;
    for _ in 0..count {
        input.read_exact(&mut record)?;
        let id = number(&record);
        let required = number(&record[4..]) as usize;
        if id <= last_id || id as usize > MAX_PLANS || required >= 1 << n {
            return Err(invalid());
        }
        last_id = id;
        let mut scores = [0; 3];
        for (score, bytes) in scores.iter_mut().zip(record[8..].chunks_exact(8)) {
            *score = i64::from_le_bytes(bytes.try_into().unwrap());
        }
        plans.push(Plan { id, scores });
        requirements.push(required);
    }
    if input.read(&mut [0])? != 0 {
        return Err(invalid());
    }
    let mut rows = vec![Row::default(); 1 << n];
    for (i, mask) in requirements.into_iter().enumerate() {
        rows[mask].merge(
            Row {
                count: 1,
                best: [i as u32; 3],
            },
            &plans,
        );
    }
    reduce(&mut rows, &plans);
    // Yggdrasil numbers worlds by denied conditions, starting with all yes.
    for row in rows.iter().rev() {
        out.write_all(&row.count.to_le_bytes())?;
        for index in row.best {
            let id = if row.count == 0 {
                0
            } else {
                plans[index as usize].id
            };
            out.write_all(&id.to_le_bytes())?;
        }
    }
    out.flush()
}

fn main() -> io::Result<()> {
    run(io::stdin().lock(), BufWriter::new(io::stdout().lock()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input(n: u32, items: &[(u32, u32, [i64; 3])]) -> Vec<u8> {
        let mut buf = b"YGG1".to_vec();
        buf.extend(n.to_le_bytes());
        buf.extend((items.len() as u32).to_le_bytes());
        for &(id, mask, scores) in items {
            buf.extend(id.to_le_bytes());
            buf.extend(mask.to_le_bytes());
            for s in scores {
                buf.extend(s.to_le_bytes());
            }
        }
        buf
    }

    #[test]
    fn matches_exhaustive_search_including_ties_and_missing_ids() {
        for n in 0..=8 {
            let items: Vec<_> = (1u32..41)
                .map(|i| {
                    let cost = i64::from(i % 7);
                    (i * 2, (i * 37) % (1 << n), [cost, -i64::from(i % 3), 0])
                })
                .collect();
            let mut out = vec![];
            run(&input(n, &items)[..], &mut out).unwrap();
            assert_eq!(out.len(), 16 << n);
            for (denied, record) in out.chunks_exact(16).enumerate() {
                let valid: Vec<_> = items
                    .iter()
                    .filter(|p| (p.1 & denied as u32) == 0)
                    .collect();
                assert_eq!(number(record) as usize, valid.len());
                for k in 0..3 {
                    let expected = valid
                        .iter()
                        .min_by_key(|p| (p.2[k], p.2[0], p.0))
                        .map_or(0, |p| p.0);
                    assert_eq!(number(&record[4 + 4 * k..]), expected);
                }
            }
        }
    }

    #[test]
    fn empty_catalog() {
        let mut out = vec![];
        run(&input(1, &[])[..], &mut out).unwrap();
        assert_eq!(out, vec![0; 32]);
    }

    #[test]
    fn rejects_bad_data_before_allocating_worlds() {
        for bytes in [
            input(25, &[]),
            input(2, &[(1, 4, [0; 3])]),
            input(0, &[(0, 0, [0; 3])]),
            vec![],
        ] {
            assert!(run(&bytes[..], io::sink()).is_err());
        }
    }
}
