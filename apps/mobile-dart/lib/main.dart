import 'package:flutter/material.dart';

void main() {
  runApp(const CatatkuApp());
}

class CatatkuApp extends StatelessWidget {
  const CatatkuApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Catatku Pastel',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFBAE6FD), // Biru pastel
          secondary: const Color(0xFFFBCFE8), // Pink pastel
        ),
        useMaterial3: true,
      ),
      home: const Scaffold(
        body: Center(
          child: Text('Catatku Mobile (Dart/Flutter) Siap'),
        ),
      ),
    );
  }
}
