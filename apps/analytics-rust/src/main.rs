/// Service analitik & ekspor CSV berkecepatan tinggi untuk Catatku
fn main() {
    let sample_expenses = vec![22_000_i64, 18_000, 35_000];
    let total: i64 = sample_expenses.iter().sum();
    println!("Catatku Rust Analytics siap. Contoh total pengeluaran: Rp {}", total);
}
