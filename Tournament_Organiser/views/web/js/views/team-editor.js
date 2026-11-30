import { validateControl, validateUniqueNames } from './input-validation.js';
import { logoPicker } from './branding.js';

export function teamEditor({ element, field, button, name, value = {}, memberPrefix }) {
  const panel = element('div', '', { class: 'team-editor' });
  const teamLogo = logoPicker('Team logo (optional)', () => name.value, value.logo);
  const roster = element('div', '', { class: 'team-editor-members' });
  const members = [];
  const add = button('Add member', () => addMember());
  function addMember(member = {}) {
    const row = element('div', '', { class: 'team-member-editor' });
    const input = field(row, 'Member name', element('input', '', { type: 'text', maxlength: '80', required: '' }), 'Required. Up to 80 characters. Member names must be unique within this team.');
    input.value = member.name ?? '';
    const image = logoPicker('Member image (optional)', () => input.value, member.logo);
    const entry = { input, image };
    const remove = button('Remove member', () => {
      members.splice(members.indexOf(entry), 1);
      row.remove();
      update();
    });
    entry.remove = remove;
    members.push(entry);
    input.addEventListener('input', image.update);
    row.append(image.container, remove);
    roster.append(row);
    update();
  }

  function update() {
    add.disabled = members.length >= 16;
    for (const [index, member] of members.entries()) {
      const label = `${memberPrefix} member ${index + 1} name`;
      member.input.parentElement.querySelector('span').textContent = label;
      member.input.setAttribute('aria-label', label);
      member.remove.disabled = members.length === 1;
    }
  }

  name.addEventListener('input', teamLogo.update);
  panel.append(teamLogo.container, element('h3', 'Team members'), roster, add);
  for (const member of value.members?.length ? value.members : [{}]) addMember(member);
  return {
    panel,
    async value() {
      const inputs = members.map(({ input }) => input);
      const invalid = inputs.find(input => !validateControl(input));
      if (invalid) {
        invalid.focus();
        throw new Error('Enter a member name with 1–80 characters in the highlighted field.');
      }
      if (!validateUniqueNames(inputs, 'Member name')) {
        throw new Error('Change the repeated member names in the highlighted fields.');
      }
      const roster = await Promise.all(members.map(async ({ input, image }) => ({ name: input.value.trim(), logo: await image.value() })));
      if (roster.some(member => !member.name)) throw new Error('Enter a name for each team member.');
      if (new Set(roster.map(member => member.name.toLowerCase())).size !== roster.length) {
        throw new Error('Member names must be unique within a team.');
      }
      return { logo: await teamLogo.value(), members: roster };
    },
  };
}
