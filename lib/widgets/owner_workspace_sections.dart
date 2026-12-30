import 'package:flutter/material.dart';

/// Navigation and layout only. This widget must never determine admission.
class OwnerWorkspaceSection {
  const OwnerWorkspaceSection({
    required this.id,
    required this.label,
    required this.icon,
    required this.children,
  });
  final String id;
  final String label;
  final IconData icon;
  final List<Widget> children;
}

/// One set of function routes, adapted to the available viewport. Only the
/// already-admitted owner dashboard constructs this widget with live controls.
class OwnerWorkspaceSections extends StatefulWidget {
  const OwnerWorkspaceSections({super.key, required this.sections});
  final List<OwnerWorkspaceSection> sections;

  @override
  State<OwnerWorkspaceSections> createState() => _OwnerWorkspaceSectionsState();
}

class _OwnerWorkspaceSectionsState extends State<OwnerWorkspaceSections> {
  String? _selectedId;
  final _bucket = PageStorageBucket();

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final sections = widget.sections;
      if (sections.isEmpty) return const SizedBox.shrink();
      final selected = sections.firstWhere(
        (section) => section.id == _selectedId,
        orElse: () => sections.first,
      );
      void select(String? id) {
        if (id != null && id != selected.id) {
          setState(() => _selectedId = id);
        }
      }
      final content = Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1180),
          child: PageStorage(
            bucket: _bucket,
            child: ListView(
              key: PageStorageKey('owner-section-${selected.id}'),
              padding: const EdgeInsets.all(16),
              children: [
                Semantics(
                  header: true,
                  child: Text(selected.label, style: Theme.of(context).textTheme.titleLarge),
                ),
                const SizedBox(height: 12),
                ...selected.children,
              ],
            ),
          ),
        ),
      );
      if (constraints.maxWidth >= 900) {
        return Row(
          children: [
            SizedBox(
              width: 252,
              child: Material(
                color: Theme.of(context).colorScheme.surfaceContainer,
                child: ListView(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  children: [
                    for (final section in sections)
                      ListTile(
                        key: ValueKey('owner-nav-${section.id}'),
                        selected: section.id == selected.id,
                        leading: Icon(section.icon),
                        title: Text(section.label),
                        onTap: () => select(section.id),
                      ),
                  ],
                ),
              ),
            ),
            const VerticalDivider(width: 1),
            Expanded(child: content),
          ],
        );
      }
      return Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
            child: DropdownButton<String>(
              key: const ValueKey('owner-section-selector'),
              value: selected.id,
              isExpanded: true,
              itemHeight: null,
              onChanged: select,
              items: [
                for (final section in sections)
                  DropdownMenuItem(
                    value: section.id,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Row(children: [
                        Icon(section.icon),
                        const SizedBox(width: 8),
                        Expanded(child: Text(section.label)),
                      ]),
                    ),
                  ),
              ],
            ),
          ),
          Expanded(child: content),
        ],
      );
    },
  );
}
