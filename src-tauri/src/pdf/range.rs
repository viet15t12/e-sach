//! Phân tích header HTTP `Range` (RFC 9110, chỉ đơn vị `bytes`).
//!
//! Module này không phụ thuộc crate ngoài để có thể test độc lập:
//! `rustc --test range.rs && ./range`

/// Giới hạn dung lượng mỗi phản hồi 206 (8 MiB). Dùng để chặn các request
/// kiểu `bytes=0-` làm Rust đọc cả file 300 MB vào RAM; theo HTTP, server
/// được phép trả ít hơn phạm vi yêu cầu, pdf.js sẽ tự xin tiếp.
pub const MAX_CHUNK: u64 = 8 * 1024 * 1024;

/// Phạm vi byte, **bao gồm cả hai đầu** (đúng ngữ nghĩa `Content-Range`).
#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub struct ByteRange {
    pub start: u64,
    pub end: u64,
}

impl ByteRange {
    pub fn len(&self) -> u64 {
        self.end - self.start + 1
    }

    pub fn is_empty(&self) -> bool {
        false
    }

    /// Cắt phạm vi xuống tối đa `max` byte (giữ nguyên `start`).
    pub fn clamp_len(self, max: u64) -> ByteRange {
        if self.len() > max {
            ByteRange { start: self.start, end: self.start + max - 1 }
        } else {
            self
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum RangeError {
    /// Header sai cú pháp hoặc đơn vị khác `bytes` -> bỏ qua Range, trả 200.
    Malformed,
    /// Phạm vi nằm ngoài file -> 416.
    Unsatisfiable,
}

/// Phân tích `Range` cho file dài `total` byte.
///
/// Hỗ trợ `bytes=a-b`, `bytes=a-`, `bytes=-n`. Nếu có nhiều phạm vi
/// (`bytes=0-1,5-9`) chỉ dùng phạm vi đầu tiên.
pub fn parse_range(header: &str, total: u64) -> Result<ByteRange, RangeError> {
    let spec = header.trim().strip_prefix("bytes=").ok_or(RangeError::Malformed)?;
    let first = spec.split(',').next().unwrap_or("").trim();
    let (a, b) = first.split_once('-').ok_or(RangeError::Malformed)?;
    let (a, b) = (a.trim(), b.trim());

    if total == 0 {
        return Err(RangeError::Unsatisfiable);
    }

    let range = if a.is_empty() {
        // Hậu tố: n byte cuối file (pdf.js dùng để đọc xref ở cuối file).
        let n: u64 = b.parse().map_err(|_| RangeError::Malformed)?;
        if n == 0 {
            return Err(RangeError::Unsatisfiable);
        }
        ByteRange { start: total.saturating_sub(n), end: total - 1 }
    } else {
        let start: u64 = a.parse().map_err(|_| RangeError::Malformed)?;
        let end: u64 = if b.is_empty() {
            total - 1
        } else {
            b.parse::<u64>().map_err(|_| RangeError::Malformed)?.min(total - 1)
        };
        if start >= total || start > end {
            return Err(RangeError::Unsatisfiable);
        }
        ByteRange { start, end }
    };
    Ok(range)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn closed_range() {
        assert_eq!(parse_range("bytes=0-1023", 5000), Ok(ByteRange { start: 0, end: 1023 }));
    }

    #[test]
    fn end_is_clamped_to_file() {
        assert_eq!(parse_range("bytes=4000-9999", 5000), Ok(ByteRange { start: 4000, end: 4999 }));
    }

    #[test]
    fn open_ended() {
        assert_eq!(parse_range("bytes=100-", 5000), Ok(ByteRange { start: 100, end: 4999 }));
    }

    #[test]
    fn suffix_range_reads_tail() {
        assert_eq!(parse_range("bytes=-1024", 5000), Ok(ByteRange { start: 3976, end: 4999 }));
        // hậu tố lớn hơn file -> cả file
        assert_eq!(parse_range("bytes=-9999", 5000), Ok(ByteRange { start: 0, end: 4999 }));
    }

    #[test]
    fn multi_range_uses_first() {
        assert_eq!(parse_range("bytes=0-9, 20-29", 5000), Ok(ByteRange { start: 0, end: 9 }));
    }

    #[test]
    fn unsatisfiable() {
        assert_eq!(parse_range("bytes=5000-", 5000), Err(RangeError::Unsatisfiable));
        assert_eq!(parse_range("bytes=10-5", 5000), Err(RangeError::Unsatisfiable));
        assert_eq!(parse_range("bytes=-0", 5000), Err(RangeError::Unsatisfiable));
        assert_eq!(parse_range("bytes=0-1", 0), Err(RangeError::Unsatisfiable));
    }

    #[test]
    fn malformed() {
        assert_eq!(parse_range("items=0-1", 5000), Err(RangeError::Malformed));
        assert_eq!(parse_range("bytes=abc-1", 5000), Err(RangeError::Malformed));
        assert_eq!(parse_range("bytes=5", 5000), Err(RangeError::Malformed));
        assert_eq!(parse_range("", 5000), Err(RangeError::Malformed));
    }

    #[test]
    fn clamp_len_caps_response() {
        let r = ByteRange { start: 10, end: 10_000_000 }.clamp_len(MAX_CHUNK);
        assert_eq!(r.len(), MAX_CHUNK);
        assert_eq!(r.start, 10);
        let small = ByteRange { start: 0, end: 99 }.clamp_len(MAX_CHUNK);
        assert_eq!(small.len(), 100);
    }
}
